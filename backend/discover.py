"""The public Discovery list: quizzes teachers marked Public, most popular first."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from fastapi.security import HTTPAuthorizationCredentials
from auth import bearer, host_from_token
from db import get_db
from models import GameResult, Host, Question, Quiz
from quizzes import detail

router = APIRouter(prefix="/discover")


def like_pattern(term):
    """Searches match the words literally: % and _ typed by a person aren't wildcards."""
    return "%" + term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


@router.get("")
def discover(q: str = Query("", max_length=40), limit: int = Query(60, ge=1, le=60),
             db: Session = Depends(get_db)):
    """Open to everyone, no login. Only Public quizzes, and only a teacher's chosen name (never their email).

    Popularity = finished games of the quiz, then the number of players across them, then newest.
    """
    played = (select(GameResult.quiz_id, func.count().label("plays"),
                     func.coalesce(func.sum(GameResult.player_count), 0).label("players"))
              .where(GameResult.quiz_id.is_not(None)).group_by(GameResult.quiz_id).subquery())
    sized = (select(Question.quiz_id, func.count().label("n")).group_by(Question.quiz_id).subquery())
    plays = func.coalesce(played.c.plays, 0)
    players = func.coalesce(played.c.players, 0)
    query = (select(Quiz, Host.name, plays, players, func.coalesce(sized.c.n, 0))
             .join(Host, Host.id == Quiz.host_id)
             .outerjoin(played, played.c.quiz_id == Quiz.id)
             .outerjoin(sized, sized.c.quiz_id == Quiz.id)
             .where(Quiz.visibility == "public"))
    term = " ".join(q.split())
    if term:
        pattern = like_pattern(term)
        query = query.where(Quiz.title.ilike(pattern, escape="\\") | Host.name.ilike(pattern, escape="\\"))
    rows = db.execute(query.order_by(plays.desc(), players.desc(), Quiz.id.desc()).limit(limit)).all()
    return [{"id": quiz.id, "title": quiz.title, "cover_color": quiz.cover_color,
             "teacher": name or "A teacher", "plays": int(p), "players": int(pl),
             "question_count": int(n)} for quiz, name, p, pl, n in rows]


@router.get("/{quiz_id}")
def read_public(quiz_id: int, credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
                db: Session = Depends(get_db)):
    """A public quiz's questions: open to everyone, students and logged-out visitors included.

    The correct answers are only sent to a logged-in teacher who wants their own copy.
    """
    quiz = db.get(Quiz, quiz_id)
    if quiz is None or quiz.visibility != "public":
        raise HTTPException(404, "Quiz not found.")
    viewer = host_from_token(db, credentials.credentials) if credentials else None
    full = detail(quiz)
    owner = db.get(Host, quiz.host_id)
    full["teacher"] = owner.name if owner and owner.name else "A teacher"
    if viewer is None or viewer.role != "teacher":
        for q in full["questions"]:
            del q["correct_index"]
    return full
