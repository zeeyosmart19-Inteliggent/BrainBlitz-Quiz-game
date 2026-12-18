"""End-to-end API and WebSocket tests.

They use a throwaway SQLite file unless TEST_DATABASE_URL is set. Never point
TEST_DATABASE_URL at a database you care about: every test drops all the tables.
"""
import asyncio
import os
import tempfile

import pytest

_folder = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", f"sqlite:///{_folder}/test.db")
os.environ["JWT_SECRET"] = "test-only-secret-that-is-long-enough-123456"

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import select  # noqa: E402
from starlette.websockets import WebSocketDisconnect  # noqa: E402

import live  # noqa: E402
import rooms  # noqa: E402
from db import Base, SessionLocal, engine  # noqa: E402
from main import app  # noqa: E402
from models import AnswerLog, GameRoom, Player  # noqa: E402
from scoring import score_answer  # noqa: E402


class Clock:
    now = 1000.0

    def __call__(self):
        return self.now


@pytest.fixture
def clock(monkeypatch):
    fake = Clock()
    monkeypatch.setattr(live, "clock", fake)
    return fake


@pytest.fixture
def client():
    Base.metadata.drop_all(engine)
    for store in (live.connections, live.locks, live.open_questions, live.seen):
        store.clear()
    with TestClient(app) as test_client:
        yield test_client


def account(client, email="teacher@example.com"):
    body = {"email": email, "password": "correct horse"}
    assert client.post("/signup", json=body).status_code == 201
    token = client.post("/login", json=body).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def question(**changes):
    return {"text": "Which is the Red Planet?", "type": "quiz",
            "answers": ["Venus", "Mars", "Jupiter", ""], "correct_index": 1,
            "time_limit_seconds": 10, "points_mode": "standard", **changes}


def make_quiz(client, headers, questions=None):
    response = client.post("/quizzes", headers=headers, json={
        "title": "Space", "cover_color": "#7C3AED", "visibility": "private",
        "questions": questions or [question()]})
    assert response.status_code == 201, response.text
    return response.json()["id"]


def make_room(client, headers, quiz_id, names=("Ann", "Ben", "Cat"), mode="classic"):
    pin = client.post("/rooms", headers=headers,
                      json={"quiz_id": quiz_id, "mode": mode}).json()["pin"]
    ids = [client.post(f"/rooms/{pin}/join", json={"nickname": n, "avatar": "🐸"}).json()["player_id"]
           for n in names]
    return pin, ids


def until(socket, kind):
    for _ in range(40):
        event = socket.receive_json()
        if event["type"] == kind:
            return event
    raise AssertionError(f"no {kind} event")


def test_health(client):
    assert client.get("/health").json() == {"status": "ok", "database": "connected"}


def test_accounts(client):
    headers = account(client)
    again = client.post("/signup", json={"email": "TEACHER@example.com", "password": "another one"})
    assert again.status_code == 409
    assert client.post("/login", json={"email": "teacher@example.com",
                                       "password": "wrong"}).status_code == 401
    assert client.post("/login", json={"email": "nobody@example.com",
                                       "password": "wrong"}).status_code == 401
    assert client.get("/me").status_code == 401
    assert client.get("/me", headers={"Authorization": "Bearer nonsense"}).status_code == 401
    me = client.get("/me", headers=headers).json()
    assert me["email"] == "teacher@example.com" and set(me) == {"id", "email", "role", "name", "coins", "skin"}


@pytest.mark.parametrize("bad", [
    {"text": "   "}, {"answers": ["Only", "", "", ""], "correct_index": 0},
    {"correct_index": 4}, {"correct_index": 3}, {"correct_index": None},
    {"type": "true_false", "answers": ["True", "False", "Maybe"], "correct_index": 0},
    {"time_limit_seconds": 7}, {"type": "poll", "correct_index": 1}])
def test_invalid_question_saves_nothing(client, bad):
    headers = account(client)
    body = {"title": "x", "cover_color": "#7C3AED", "questions": [question(), question(**bad)]}
    assert client.post("/quizzes", headers=headers, json=body).status_code == 422
    assert client.get("/quizzes", headers=headers).json() == []


def test_quizzes_belong_to_their_host(client):
    mine, theirs = account(client), account(client, "other@example.com")
    quiz_id = make_quiz(client, mine)
    assert client.get("/quizzes", headers=theirs).json() == []
    body = {"title": "stolen", "cover_color": "#000000", "questions": [question()]}
    assert client.get(f"/quizzes/{quiz_id}", headers=theirs).status_code == 404
    assert client.put(f"/quizzes/{quiz_id}", headers=theirs, json=body).status_code == 404
    assert client.delete(f"/quizzes/{quiz_id}", headers=theirs).status_code == 404
    assert client.post("/rooms", headers=theirs, json={"quiz_id": quiz_id}).status_code == 404
    updated = client.put(f"/quizzes/{quiz_id}", headers=mine, json={
        **body, "title": "New", "questions": [question(text="One"), question(text="Two")]}).json()
    assert updated["title"] == "New" and [q["text"] for q in updated["questions"]] == ["One", "Two"]
    assert client.get("/quizzes", headers=mine).json()[0]["question_count"] == 2


def test_quiz_in_play_is_protected(client):
    headers = account(client)
    quiz_id = make_quiz(client, headers)
    pin, _ = make_room(client, headers, quiz_id)
    assert client.delete(f"/quizzes/{quiz_id}", headers=headers).status_code == 409
    assert client.post(f"/rooms/{pin}/end", headers=headers).status_code == 200
    assert client.delete(f"/quizzes/{quiz_id}", headers=headers).status_code == 204


def test_pin_collision_is_retried(client, monkeypatch):
    headers = account(client)
    quiz_id = make_quiz(client, headers)
    pins = iter(["111111", "111111", "222222", "111111"])
    monkeypatch.setattr(rooms, "new_pin", lambda: next(pins))
    create = lambda: client.post("/rooms", headers=headers, json={"quiz_id": quiz_id}).json()["pin"]
    assert [create(), create()] == ["111111", "222222"]
    client.post("/rooms/111111/end", headers=headers)
    assert create() == "111111"         # free again once that room has ended


def test_joining_and_starting(client):
    headers = account(client)
    pin, ids = make_room(client, headers, make_quiz(client, headers), names=("Ann", "Ben"))
    empty, _ = make_room(client, headers, make_quiz(client, headers), names=())
    assert client.post(f"/rooms/{empty}/start", headers=headers).status_code == 400   # nobody has joined
    solo, _ = make_room(client, headers, make_quiz(client, headers), names=("Solo",))
    assert client.post(f"/rooms/{solo}/start", headers=headers).status_code == 200    # one player is enough
    join = lambda name, code=pin: client.post(f"/rooms/{code}/join",
                                              json={"nickname": name, "avatar": "🦊"})
    assert join("Zed", "000000").status_code == 404
    assert join("  ann ").status_code == 409
    assert join("Cat").status_code == 201
    other = account(client, "other@example.com")
    assert client.post(f"/rooms/{pin}/start", headers=other).status_code == 404
    assert client.post(f"/rooms/{pin}/start").status_code == 401
    room = client.get(f"/rooms/{pin}").json()
    assert [p["nickname"] for p in room["players"]].count("Cat") == 1
    assert ids[0] not in str(room)
    assert client.post(f"/rooms/{pin}/start", headers=headers).status_code == 200
    assert join("Late").status_code == 201        # Classic takes late joiners, like Kahoot


def test_blitz_late_joiner_gets_a_car_and_starts_at_zero(client):
    headers = account(client)
    quiz_id = make_quiz(client, headers)
    pin, _ = make_room(client, headers, quiz_id, mode="blitz_racer")
    client.post(f"/rooms/{pin}/start", headers=headers)
    late = client.post(f"/rooms/{pin}/join", json={"nickname": "Late", "avatar": "🐒"})
    assert late.status_code == 201 and late.json()["car"]
    with SessionLocal() as db:
        room = db.scalar(select(GameRoom).where(GameRoom.pin == pin))
        assert late.json()["player_id"] not in room.mode_state["positions"]
        assert len({p.car for p in db.scalars(select(Player))}) == 4


def test_scoring_rule():
    class Q:
        type, correct_index, time_limit_seconds, points_mode = "quiz", 1, 10, "standard"
    assert score_answer(Q, 1, 0, 0) == (1000, 1)
    assert score_answer(Q, 1, 10_000, 0) == (500, 1)
    assert score_answer(Q, 1, 2_700, 0) == (865, 1)
    assert score_answer(Q, 1, 0, 2) == (1100, 3)
    assert score_answer(Q, 0, 0, 5) == (0, 0)


def test_full_game_over_websockets(client, clock):
    headers = account(client)
    token = headers["Authorization"].split()[1]
    quiz_id = make_quiz(client, headers, [question(), question(text="Second")])
    pin, ids = make_room(client, headers, quiz_id)
    url = f"/rooms/{pin}/ws"

    with client.websocket_connect(url) as host:
        host.send_json({"type": "auth", "token": token})
        assert host.receive_json()["type"] == "state"
        sockets = []
        for player_id in ids:
            socket = client.websocket_connect(url).__enter__()
            socket.send_json({"type": "auth", "player_id": player_id})
            assert socket.receive_json()["type"] == "state"
            sockets.append(socket)
            assert until(host, "player_joined")["avatar"] == "🐸"
        ann, ben, cat = sockets

        client.post(f"/rooms/{pin}/start", headers=headers)
        shown = [until(s, "question_shown") for s in [host, *sockets]]
        assert all(event == shown[0] for event in shown)
        assert "correct_index" not in str(shown[0])
        assert [a["shape"] for a in shown[0]["question"]["answers"]] == ["triangle", "diamond", "circle"]

        clock.now += 2.7
        ann.send_json({"type": "answer_submitted", "chosen_index": 1, "server_elapsed_ms": 1})
        assert until(ann, "answer_submitted")["accepted"]
        board = until(host, "leaderboard")["players"]
        assert board[0]["nickname"] == "Ann" and board[0]["score"] == 865   # the server's own time
        ann.send_json({"type": "answer_submitted", "chosen_index": 0})      # second try: ignored
        ben.send_json({"type": "answer_submitted", "chosen_index": 9})      # nonsense: ignored
        ben.send_json({"type": "answer_submitted", "chosen_index": 0})
        assert until(host, "answer_count")["answered"] == 2

        # Cat's phone drops and comes back with the same player_id
        dropped = cat
        dropped.close()                      # exiting here would cancel the server's cleanup
        assert until(host, "player_reconnecting")["nickname"] == "Cat"
        dropped.__exit__(None, None, None)
        cat = client.websocket_connect(url).__enter__()
        cat.send_json({"type": "auth", "player_id": ids[2]})
        state = cat.receive_json()
        assert state["you"]["score"] == 0 and state["answered"] is False
        assert state["question"]["index"] == 0
        assert until(host, "player_reconnected")["nickname"] == "Cat"

        cat.send_json({"type": "answer_submitted", "chosen_index": 1})      # last one in
        reveal = until(cat, "reveal")
        assert reveal["correct_index"] == 1 and reveal["counts"] == [1, 2, 0, 0]
        assert until(cat, "leaderboard")["players"][0]["score"] >= 865
        ann.send_json({"type": "answer_submitted", "chosen_index": 1})      # after reveal: ignored

        assert client.post(f"/rooms/{pin}/next", headers=headers).json()["status"] == "question"
        assert until(ann, "question_shown")["index"] == 1
        clock.now += 11
        ann.send_json({"type": "answer_submitted", "chosen_index": 1})      # too late: ignored
        clock.now -= 11
        for socket in (ann, ben, cat):
            socket.send_json({"type": "answer_submitted", "chosen_index": 1})
        until(host, "reveal"), until(host, "reveal")
        assert client.post(f"/rooms/{pin}/next", headers=headers).json()["status"] == "ended"
        until(ann, "game_over")
        for socket in (ann, ben, cat):
            socket.__exit__(None, None, None)

    with SessionLocal() as db:
        log = list(db.scalars(select(AnswerLog)))
        assert len(log) == 6                                     # one per scored answer
        assert sorted(a.points_awarded for a in log)[0] == 0     # wrong answers are logged too
        for player in db.scalars(select(Player)):
            assert player.score == sum(a.points_awarded for a in log if a.player_id == player.id)


def test_timer_reveals_and_skipping_breaks_the_streak(client, monkeypatch):
    async def quick(_):
        await asyncio.sleep(0.3)
    monkeypatch.setattr(live, "sleep", quick)
    headers = account(client)
    pin, ids = make_room(client, headers, make_quiz(client, headers))
    with SessionLocal() as db:
        db.get(Player, ids[0]).streak = 2
        db.commit()
    with client.websocket_connect(f"/rooms/{pin}/ws") as host:
        host.send_json({"type": "auth", "token": headers["Authorization"].split()[1]})
        host.receive_json()
        client.post(f"/rooms/{pin}/start", headers=headers)
        assert until(host, "reveal")["counts"] == [0, 0, 0, 0]
    with SessionLocal() as db:
        assert db.get(Player, ids[0]).streak == 0


def test_blitz_race_tie_goes_to_the_faster_answer(client, clock):
    headers = account(client)
    quiz_id = make_quiz(client, headers, [question() for _ in range(6)])
    pin, ids = make_room(client, headers, quiz_id, mode="blitz_racer")
    url = f"/rooms/{pin}/ws"
    sockets = []
    for player_id in ids:
        socket = client.websocket_connect(url).__enter__()
        socket.send_json({"type": "auth", "player_id": player_id})
        socket.receive_json()
        sockets.append(socket)
    client.post(f"/rooms/{pin}/start", headers=headers)
    for number in range(5):             # Ann and Ben reach 500 on the 5th question
        until(sockets[0], "question_shown")
        for socket, chosen in zip(sockets, (1, 1, 0)):
            socket.send_json({"type": "answer_submitted", "chosen_index": chosen})
        until(sockets[0], "reveal")
        client.post(f"/rooms/{pin}/next", headers=headers)
    with SessionLocal() as db:
        ann, ben, cat = (db.get(Player, i) for i in ids)
        assert ann.finished_at and ben.finished_at and cat.finished_at is None
        assert ann.finished_at <= ben.finished_at
        assert db.get(GameRoom, ann.room_id).mode_state["positions"][ids[0]] == 500
    for socket in sockets:
        socket.__exit__(None, None, None)


@pytest.mark.parametrize("hello", [{"type": "auth", "player_id": "made-up"},
                                   {"type": "auth", "token": "nonsense"}, {"type": "hello"}])
def test_strangers_cannot_connect(client, hello):
    headers = account(client)
    pin, _ = make_room(client, headers, make_quiz(client, headers))
    with client.websocket_connect(f"/rooms/{pin}/ws") as socket:
        socket.send_json(hello)
        with pytest.raises(WebSocketDisconnect):
            socket.receive_json()


def test_modes_with_setup_close_when_the_game_starts(client):
    headers = account(client)
    quiz = make_quiz(client, headers, [question()])
    pin = client.post("/rooms", headers=headers, json={"quiz_id": quiz, "mode": "crypto_crunch"}).json()["pin"]
    assert client.post(f"/rooms/{pin}/join", json={"nickname": "Ann", "avatar": "🐒"}).status_code == 201
    assert client.post(f"/rooms/{pin}/start", headers=headers).status_code == 200
    assert client.post(f"/rooms/{pin}/join", json={"nickname": "Late", "avatar": "🐒"}).status_code == 409
