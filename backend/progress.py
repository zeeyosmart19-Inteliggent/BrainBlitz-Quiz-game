"""What each kind of account sees on its home page: a student's progress, a teacher's past games."""
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from auth import current_host, current_student
from db import get_db
from models import GameResult, GameRoom, Host, Player

router = APIRouter(prefix="/me")
BADGES = (("⚡", "Speed Demon"), ("🎯", "Sharpshooter"), ("🔥", "On Fire"))
XP_PER_LEVEL = 2000


@router.get("/progress")
def student_progress(student: Host = Depends(current_student), db: Session = Depends(get_db)):
    """Only this student's own games: the query is filtered by the account in the token."""
    rows = db.execute(select(Player, GameResult, GameRoom)
                      .join(GameRoom, Player.room_id == GameRoom.id)
                      .join(GameResult, GameResult.room_id == GameRoom.id)
                      .where(Player.account_id == student.id)
                      .order_by(GameResult.id.desc())).all()
    games, earned = [], {name: 0 for _, name in BADGES}
    for player, result, _ in rows:
        mine = next((r for r in result.data["leaderboard"] if r["player_id"] == player.id), None)
        if mine is None:
            continue
        for badge in mine["badges"]:
            if badge["earned"]:
                earned[badge["name"]] += 1
        games.append({"title": result.title, "mode": result.mode, "when": result.created_at.isoformat(),
                      "rank": mine["rank"], "players": result.player_count, "score": mine["score"],
                      "accuracy": mine["accuracy"], "best_streak": mine["best_streak"],
                      "coins": result.data.get("coins", {}).get(str(student.id), 0),
                      "badges": [b["icon"] for b in mine["badges"] if b["earned"]]})
    points = sum(g["score"] for g in games)
    accuracies = [g["accuracy"] for g in games if g["accuracy"] is not None]
    return {"name": student.name or student.email.split("@")[0][:20],
            "games_played": len(games), "total_points": points,
            "wins": sum(g["rank"] == 1 for g in games),
            "avg_accuracy": int(sum(accuracies) / len(accuracies) + .5) if accuracies else None,
            "best_streak": max((g["best_streak"] for g in games), default=0),
            "coins": student.coins, "level": 1 + points // XP_PER_LEVEL, "xp_into_level": points % XP_PER_LEVEL,
            "xp_per_level": XP_PER_LEVEL,
            "badges": [{"icon": icon, "name": name, "times": earned[name]} for icon, name in BADGES],
            "recent": games[:20]}


@router.get("/games")
def teacher_games(teacher: Host = Depends(current_host), db: Session = Depends(get_db)):
    results = db.scalars(select(GameResult).where(GameResult.host_id == teacher.id)
                         .order_by(GameResult.id.desc()).limit(30))
    return {"name": teacher.name or teacher.email.split("@")[0][:20], "coins": teacher.coins,
            "games": [{"game_result_id": r.id, "title": r.title, "mode": r.mode, "when": r.created_at.isoformat(),
                       "players": r.player_count, "avg_score": r.avg_score, "avg_accuracy": r.avg_accuracy,
                       "coins": r.data.get("coins", {}).get(str(teacher.id), 0)}
                      for r in results]}
