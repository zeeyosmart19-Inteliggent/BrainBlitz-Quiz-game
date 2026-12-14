"""Lesson 10 and the security review."""
import os
import subprocess
import sys
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from test_api import (account, client, clock, make_quiz, make_room, question,  # noqa: F401
                      until)

import pytest

import rooms
from db import SessionLocal
from models import AnswerLog, GameResult, GameRoom, Player

HERE = Path(__file__).parent


@pytest.fixture(autouse=True)
def fresh_limits():
    rooms.join_attempts.clear()


def connect(client, pin, hello):
    socket = client.websocket_connect(f"/rooms/{pin}/ws").__enter__()
    socket.send_json({"type": "auth", **hello})
    assert socket.receive_json()["type"] == "state"
    return socket


def play(client, headers, picks, names=("=Ann", "Ben", "Cat"), mode="classic", questions=3):
    """picks[q][p] is player p's choice on question q (None = no answer). Correct is 1."""
    quiz = make_quiz(client, headers, [question(text=f"Q{i + 1}") for i in range(questions)])
    pin, ids = make_room(client, headers, quiz, names=names, mode=mode)
    host = connect(client, pin, {"token": headers["Authorization"].split()[1]})
    sockets = [connect(client, pin, {"player_id": i}) for i in ids]
    client.post(f"/rooms/{pin}/start", headers=headers)
    for number, row in enumerate(picks):
        for socket, pick in zip(sockets, row):
            if pick is not None:
                socket.send_json({"type": "answer_submitted", "chosen_index": pick})
        if None not in row:
            until(host, "reveal")
        if number < len(picks) - 1:
            client.post(f"/rooms/{pin}/next", headers=headers)
    return pin, ids, quiz, host, sockets


def close(*sockets):
    for socket in sockets:
        socket.__exit__(None, None, None)


def test_end_results_report_and_csv(client, clock):
    headers, stranger = account(client), account(client, "other@example.com")
    picks = [[1, 1, 1], [1, 0, 0], [1, 1, 0]]       # question 2 is the hardest
    pin, ids, quiz, host, sockets = play(client, headers, picks)
    assert client.get(f"/rooms/{pin}/results", headers=headers).status_code == 404   # not over yet
    assert client.post(f"/rooms/{pin}/end", headers=stranger).status_code == 404
    ended = client.post(f"/rooms/{pin}/end", headers=headers).json()
    assert client.post(f"/rooms/{pin}/end", headers=headers).status_code == 404      # only once
    result_id = ended["game_result_id"]
    close(host, *sockets)

    with SessionLocal() as db:
        [row] = db.scalars(select(GameResult))
        assert (row.player_count, row.avg_accuracy) == (3, 67)

    assert client.get(f"/rooms/{pin}/results").status_code == 401                    # PIN alone
    assert client.get(f"/rooms/{pin}/results", headers=stranger).status_code == 404
    mine = client.get(f"/rooms/{pin}/results", headers={"X-Player-Id": ids[0]}).json()
    assert mine["you"]["rank"] == 1 and mine["you"]["accuracy"] == 100
    assert mine["you"]["best_streak"] == 3
    assert [b["earned"] for b in mine["you"]["badges"]] == [True, True, True]
    assert [r["accuracy"] for r in mine["leaderboard"]] == [100, 67, 33]
    assert not any(i in str(mine) for i in ids)

    assert client.get(f"/results/{result_id}/report").status_code == 401
    assert client.get(f"/results/{result_id}/report", headers=stranger).status_code == 404
    assert client.get(f"/results/{result_id}/report.csv", headers=stranger).status_code == 404
    data = client.get(f"/results/{result_id}/report", headers=headers).json()
    assert [(q["number"], q["accuracy"]) for q in data["questions"]] == [(2, 33), (3, 67), (1, 100)]
    assert data["hardest"] == 2
    assert [p["nickname"] for p in data["needs_help"]] == ["Cat"]

    download = client.get(f"/results/{result_id}/report.csv", headers=headers)
    assert download.headers["content-type"] == "text/csv; charset=utf-8"
    assert 'attachment; filename="brainblitz-space-' in download.headers["content-disposition"]
    assert "'=Ann" in download.text and ",=Ann" not in download.text

    # The report is a snapshot: deleting the quiz doesn't change it
    assert client.delete(f"/quizzes/{quiz}", headers=headers).status_code == 204
    assert client.get(f"/results/{result_id}/report", headers=headers).json() == data


def test_ending_mid_question_ignores_the_open_question(client, clock):
    headers = account(client)
    pin, ids, _, host, sockets = play(client, headers, [[1, 1, 1], [1, None, None]])
    until(host, "player_answered")
    result_id = client.post(f"/rooms/{pin}/end", headers=headers).json()["game_result_id"]
    close(host, *sockets)
    data = client.get(f"/results/{result_id}/report", headers=headers).json()
    assert len(data["questions"]) == 1 and data["avg_accuracy"] == 100


def test_closing_a_lobby_archives_nothing(client):
    headers = account(client)
    pin, _ = make_room(client, headers, make_quiz(client, headers))
    assert client.post(f"/rooms/{pin}/end", headers=headers).json()["game_result_id"] is None


def test_host_id_in_a_request_is_ignored(client):
    mine, theirs = account(client), account(client, "other@example.com")
    victim = client.get("/me", headers=theirs).json()["id"]
    body = {"title": "x", "cover_color": "#000000", "questions": [question()],
            "host_id": victim, "id": 999}
    quiz = client.post("/quizzes", headers=mine, json=body).json()["id"]
    assert client.put(f"/quizzes/{quiz}", headers=mine, json=body).status_code == 200
    assert client.get("/quizzes", headers=theirs).json() == []
    pin = client.post("/rooms", headers=mine, json={"quiz_id": quiz, "host_id": victim}).json()["pin"]
    assert client.post(f"/rooms/{pin}/end", headers=theirs).status_code == 404


def test_messages_only_touch_the_sender(client, clock):
    headers = account(client)
    quiz = make_quiz(client, headers, [question(), question()])
    pin, ids = make_room(client, headers, quiz)
    host = connect(client, pin, {"token": headers["Authorization"].split()[1]})
    sockets = [connect(client, pin, {"player_id": i}) for i in ids]
    client.post(f"/rooms/{pin}/start", headers=headers)
    forged = {"type": "answer_submitted", "chosen_index": 1, "player_id": ids[1],
              "score": 99999, "points_awarded": 99999}
    host.send_json(forged)                                   # the host can't answer at all
    for _ in range(25):                                      # flood: still one scored answer
        sockets[0].send_json(forged)
    sockets[1].send_json({"type": "answer_submitted", "chosen_index": 0})
    sockets[2].send_json({"type": "answer_submitted", "chosen_index": 0})
    until(host, "reveal")
    with SessionLocal() as db:
        log = list(db.scalars(select(AnswerLog)))
        assert sorted(a.player_id for a in log) == sorted(ids)
        assert [db.get(Player, i).score for i in ids] == [1000, 0, 0]
        # and the database refuses a duplicate even if the code were bypassed
        first = log[0]
        db.add(AnswerLog(room_id=first.room_id, player_id=first.player_id,
                         question_id=first.question_id, chosen_index=1, server_elapsed_ms=1,
                         points_awarded=1000, answered_at=first.answered_at))
        with pytest.raises(IntegrityError):
            db.commit()
    close(host, *sockets)


def test_race_messages_never_reveal_player_ids(client, clock):
    headers = account(client)
    quiz = make_quiz(client, headers, [question()])
    pin, ids = make_room(client, headers, quiz, mode="blitz_racer")
    sockets = [connect(client, pin, {"player_id": i}) for i in ids]
    client.post(f"/rooms/{pin}/start", headers=headers)
    for socket in sockets:
        socket.send_json({"type": "answer_submitted", "chosen_index": 1})
    seen = []
    while not seen or seen[-1]["type"] != "race_over":
        seen.append(sockets[0].receive_json())
    assert not any(i in str(seen) for i in ids)
    assert {p["position"] for p in seen[-1]["positions"]} == {100}
    assert not any(e["type"] == "player_answered" for e in seen)    # host only
    close(*sockets)


def test_join_rate_limit_is_per_pin(client, monkeypatch):
    monkeypatch.setattr(rooms, "JOINS_PER_MINUTE", 5)
    headers = account(client)
    quiz = make_quiz(client, headers)
    first, _ = make_room(client, headers, quiz)
    second, _ = make_room(client, headers, quiz)
    join = lambda pin, name: client.post(f"/rooms/{pin}/join", json={"nickname": name, "avatar": "x"})
    assert [join(first, n).status_code for n in "de"] == [201, 201]
    blocked = join(first, "f")
    assert blocked.status_code == 429 and int(blocked.headers["retry-after"]) > 0
    assert join(second, "d").status_code == 201


def test_errors_do_not_repeat_passwords(client):
    reply = client.post("/signup", json={"email": "not-an-email", "password": "SECRET-pw-123"})
    assert reply.status_code == 422 and "SECRET-pw-123" not in reply.text


@pytest.mark.parametrize("url", [
    "SECRETPW not a url", "postgresql://u:SECRETPW@127.0.0.1:1/db",
    "postgresql://u:SECRET@PW@127.0.0.1:1/db", "postgresql://u:SECRETPW@127.0.0.1:notaport/db"])
def test_a_bad_database_address_is_never_printed(url):
    code = ("from fastapi.testclient import TestClient\nfrom main import app\n"
            "with TestClient(app) as c:\n    print(c.get('/health').text)\n")
    env = {**os.environ, "DATABASE_URL": url, "JWT_SECRET": "JWTMARKER" * 5}
    done = subprocess.run([sys.executable, "-B", "-c", code], cwd=HERE, env=env,
                          capture_output=True, text=True, timeout=60)
    output = done.stdout + done.stderr
    assert done.returncode != 0
    assert "SECRET" not in output and "JWTMARKER" not in output, output
