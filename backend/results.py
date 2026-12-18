"""Ending a game: the archive row, the podium numbers and the teacher report."""
import csv
import io
import re
import secrets

from fastapi import APIRouter, Depends, Header, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from auth import bearer, current_host, host_from_token
import modes
from blitz_racer import rank_players
from db import get_db
from models import AnswerLog, GameResult, GameRoom, Host, Player, Question, Quiz

router = APIRouter()
COINS_MIN, COINS_MAX = 50, 100


def percent(part, whole):
    return int(part / whole * 100 + 0.5) if whole else None      # rounds like the frontend


def average(values):
    values = [v for v in values if v is not None]
    return int(sum(values) / len(values) + 0.5) if values else None


def badges(accuracy, best_streak, fast):
    """The three rules, the same thresholds the frontend used."""
    return [{"icon": icon, "name": name, "how": how, "earned": earned} for icon, name, how, earned in (
        ("⚡", "Speed Demon", "2 fast correct answers", fast >= 2),
        ("🎯", "Sharpshooter", "75% accuracy or better", (accuracy or 0) >= 75),
        ("🔥", "On Fire", "3 correct in a row", best_streak >= 3))]


def archive(db, room):
    """Write the one game_results row. Call while the room is locked, BEFORE marking it ended.

    Returns None for a room that never started: there was no game.
    """
    if room.status == "lobby":
        return None
    questions = list(db.scalars(select(Question).where(Question.quiz_id == room.quiz_id)
                                .order_by(Question.position)))
    # Only questions that were actually closed count. One cut off mid-answer doesn't.
    paced = modes.is_mode(room.mode)       # self-paced: every player has their own progress ("qi" = questions finished)
    progress = room.mode_state["m"]["p"] if paced else {}
    if paced:
        closed = max((s.get("qi", 0) for s in progress.values()), default=0)
    else:
        closed = room.current_question_index + (1 if room.status == "reveal" else 0)
    asked = questions[:closed]
    players = list(db.scalars(select(Player).where(Player.room_id == room.id).order_by(Player.nickname_key)))
    log = {(a.player_id, a.question_id): a for a in
           db.scalars(select(AnswerLog).where(AnswerLog.room_id == room.id))}

    rows = []
    for rank, player in enumerate(rank_players(room, players), 1):
        reached = progress.get(player.id, {}).get("qi", 0)
        mine = [(i, q) for i, q in enumerate(asked) if (i < reached if paced else i >= player.joined_index)]
        scored = streak = best = correct = fast = 0
        for _, question in mine:
            if question.type == "poll":
                continue
            scored += 1
            answer = log.get((player.id, question.id))
            right = bool(answer and answer.points_awarded > 0)     # wrong answers score 0
            streak = streak + 1 if right else 0
            best = max(best, streak)
            correct += right
            fast += bool(right and answer.server_elapsed_ms <= question.time_limit_seconds * 1000 / 3)
        accuracy = percent(correct, scored)
        rows.append({"player_id": player.id, "rank": rank, "nickname": player.nickname,
                     "avatar": player.avatar, "score": player.score, "accuracy": accuracy,
                     "correct": correct, "scored": scored, "best_streak": best,
                     "answered": sum((player.id, q.id) in log for _, q in mine),
                     "car": player.car, "finished": player.finished_at is not None,
                     "badges": badges(accuracy, best, fast)})

    report = []
    for index, question in enumerate(asked):
        eligible = [p for p in players if (progress.get(p.id, {}).get("qi", 0) > index if paced else p.joined_index <= index)]
        answers = [log[(p.id, question.id)] for p in eligible if (p.id, question.id) in log]
        right = sum(a.points_awarded > 0 for a in answers)
        poll = question.type == "poll"
        report.append({"number": index + 1, "text": question.text, "type": question.type,
                       "answers": question.answers, "correct_index": question.correct_index,
                       "accuracy": None if poll else percent(right, len(eligible)),
                       "correct": right, "players": len(eligible),
                       "missed": len(eligible) - len(answers),
                       "votes": [sum(a.chosen_index == i for a in answers)
                                 for i in range(len(question.answers))]})

    # Coins for finishing a game: 50 to 100, once per account. A student's coins follow their place
    # (1st gets 100, last gets 50); the teacher gets a random 50 to 100 for hosting.
    # (This runs once per room: game_results.room_id is unique, so a second try would roll back.)
    coins = {}
    best_rank = {}
    account_of = {p.id: p.account_id for p in players}
    for row in rows:
        account_id = account_of[row["player_id"]]
        if account_id:
            best_rank[account_id] = min(best_rank.get(account_id, row["rank"]), row["rank"])
    spread = COINS_MAX - COINS_MIN
    for account_id in set(best_rank) | {room.host_id}:
        if account_id in best_rank and len(players) > 1:
            coins[str(account_id)] = COINS_MAX - round(spread * (best_rank[account_id] - 1) / (len(players) - 1))
        else:
            coins[str(account_id)] = COINS_MIN + secrets.randbelow(spread + 1)
        db.get(Host, account_id).coins += coins[str(account_id)]

    quiz = db.get(Quiz, room.quiz_id)
    result = GameResult(room_id=room.id, host_id=room.host_id, quiz_id=room.quiz_id,
                        title=quiz.title, mode=room.mode, player_count=len(players),
                        avg_score=average([p.score for p in players]),
                        avg_accuracy=average([r["accuracy"] for r in rows]),
                        data={"leaderboard": rows, "questions": report, "coins": coins,
                              "scored_questions": sum(q.type != "poll" for q in asked)})
    db.add(result)
    db.flush()
    return result.id


def report_of(result):
    questions = result.data["questions"]
    # Hardest first; polls have nothing to get wrong, so they go last
    ordered = sorted(questions, key=lambda q: (q["accuracy"] is None, q["accuracy"] or 0, q["number"]))
    values = [q["accuracy"] for q in questions if q["accuracy"] is not None]
    hardest = ordered[0]["number"] if len(values) > 1 and min(values) < max(values) else None
    needs_help = sorted((r for r in result.data["leaderboard"]
                         if r["accuracy"] is not None and r["correct"] / r["scored"] < .5),
                        key=lambda r: r["accuracy"])
    return {"game_result_id": result.id, "title": result.title, "mode": result.mode,
            "player_count": result.player_count, "avg_score": result.avg_score,
            "avg_accuracy": result.avg_accuracy, "hardest": hardest, "questions": ordered,
            "needs_help": [{k: r[k] for k in ("nickname", "avatar", "accuracy", "correct", "scored")}
                           for r in needs_help]}


@router.get("/rooms/{pin}/results")
def room_results(pin: str, x_player_id: str | None = Header(None), credentials=Depends(bearer),
                 db: Session = Depends(get_db)):
    """For the host (their token) or someone who played (X-Player-Id). The PIN alone isn't enough."""
    query = (select(GameResult).join(GameRoom, GameResult.room_id == GameRoom.id)
             .where(GameRoom.pin == pin).order_by(GameResult.id.desc()))
    player = db.get(Player, x_player_id) if x_player_id else None
    if player:
        query = query.where(GameResult.room_id == player.room_id)
    else:
        host = host_from_token(db, credentials.credentials) if credentials else None
        if host is None:
            raise HTTPException(401, "Log in, or join the game, to see its results.")
        query = query.where(GameResult.host_id == host.id)
    result = db.scalar(query.limit(1))
    if result is None:
        raise HTTPException(404, "There are no results for that game yet.")
    # Only your own coins: the player's account, or the host's
    mine = player.account_id if player else host.id
    coins = result.data.get("coins", {}).get(str(mine)) if mine else None
    rows, you = [], None
    for row in result.data["leaderboard"]:
        public = {k: v for k, v in row.items() if k != "player_id"}
        public["you"] = row["player_id"] == x_player_id
        rows.append(public)
        if public["you"]:
            you = public
    return {"game_result_id": result.id, "title": result.title, "mode": result.mode,
            "scored_questions": result.data["scored_questions"], "leaderboard": rows, "you": you,
            "coins": coins}


def own_result(result_id, host, db):
    result = db.get(GameResult, result_id)
    if result is None or result.host_id != host.id:
        raise HTTPException(404, "Report not found.")
    return result


@router.get("/results/{game_result_id}/report")
def report(game_result_id: int, host: Host = Depends(current_host), db: Session = Depends(get_db)):
    return report_of(own_result(game_result_id, host, db))


def safe_cell(value):
    """Stop a spreadsheet running a nickname such as =HYPERLINK(...) as a formula."""
    if isinstance(value, str) and value.startswith(("=", "+", "-", "@", "\t", "\r")):
        return "'" + value
    return "" if value is None else value


@router.get("/results/{game_result_id}/report.csv")
def report_csv(game_result_id: int, host: Host = Depends(current_host), db: Session = Depends(get_db)):
    result = own_result(game_result_id, host, db)
    data = report_of(result)
    out = io.StringIO()
    writer = csv.writer(out)
    row = lambda *cells: writer.writerow([safe_cell(c) for c in cells])
    row("Question", "Text", "Type", "Accuracy %", "Correct", "Players", "Didn't answer")
    for q in data["questions"]:
        row(q["number"], q["text"], q["type"], q["accuracy"], q["correct"], q["players"], q["missed"])
    row()
    row("Rank", "Nickname", "Score", "Accuracy %", "Correct answers", "Best streak", "Needs help")
    for r in result.data["leaderboard"]:
        row(r["rank"], r["nickname"], r["score"], r["accuracy"], r["correct"], r["best_streak"],
            "yes" if r["accuracy"] is not None and r["correct"] / r["scored"] < .5 else "no")
    name = re.sub(r"[^a-z0-9]+", "-", result.title.lower()).strip("-") or "quiz"
    # The byte order mark makes Excel read emoji and accents correctly
    return Response("\ufeff" + out.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="brainblitz-{name}-{result.id}.csv"',
                             "Cache-Control": "no-store"})
