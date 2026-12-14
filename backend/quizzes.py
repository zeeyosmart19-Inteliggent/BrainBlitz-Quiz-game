from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from auth import current_host
from db import get_db
from models import GameRoom, Host, Question, Quiz

router = APIRouter(prefix="/quizzes")


class QuestionIn(BaseModel):
    text: str
    type: Literal["quiz", "true_false", "poll"] = "quiz"
    answers: list[str] = Field(max_length=4)
    correct_index: int | None = None
    time_limit_seconds: Literal[5, 10, 20, 30]
    points_mode: Literal["standard", "double"] = "standard"

    @field_validator("text")
    @classmethod
    def has_text(cls, value):
        value = value.strip()
        if not 1 <= len(value) <= 160:
            raise ValueError("Every question needs text (160 characters at most).")
        return value

    @field_validator("answers")
    @classmethod
    def tidy(cls, value):
        value = [answer.strip() for answer in value]
        if any(len(answer) > 75 for answer in value):
            raise ValueError("Answers can be 75 characters at most.")
        return value

    @model_validator(mode="after")
    def answers_fit_the_type(self):
        filled = sum(1 for answer in self.answers if answer)
        if self.type == "true_false":
            if len(self.answers) != 2 or filled != 2:
                raise ValueError("True/False needs exactly 2 answers.")
        elif filled < 2:
            raise ValueError("Fill in at least two answers.")
        if self.type == "poll":
            if self.correct_index is not None:
                raise ValueError("A poll has no correct answer.")
        elif (self.correct_index is None or not 0 <= self.correct_index < len(self.answers)
              or not self.answers[self.correct_index]):
            raise ValueError("Mark which answer is correct.")
        return self


class QuizIn(BaseModel):
    title: str = Field(max_length=80)
    cover_color: str = Field(pattern=r"^#[0-9A-Fa-f]{6}$")
    visibility: Literal["private", "public"] = "private"
    questions: list[QuestionIn] = Field(min_length=1, max_length=100)

    @field_validator("title")
    @classmethod
    def named(cls, value):
        return value.strip() or "Untitled quiz"


def own_quiz(db, quiz_id, host):
    quiz = db.get(Quiz, quiz_id)
    # 404 rather than 403: don't confirm that someone else's quiz exists
    if quiz is None or quiz.host_id != host.id:
        raise HTTPException(404, "Quiz not found.")
    return quiz


def refuse_if_in_play(db, quiz):
    if db.scalar(select(GameRoom.id).where(GameRoom.quiz_id == quiz.id,
                                           GameRoom.status != "ended").limit(1)):
        raise HTTPException(409, "This quiz is being used by a game that hasn't ended yet.")


def build_questions(items):
    return [Question(position=position, **item.model_dump()) for position, item in enumerate(items)]


def detail(quiz):
    return {"id": quiz.id, "title": quiz.title, "cover_color": quiz.cover_color,
            "visibility": quiz.visibility, "created_at": quiz.created_at,
            "questions": [{"id": q.id, "position": q.position, "text": q.text, "type": q.type,
                           "answers": q.answers, "correct_index": q.correct_index,
                           "time_limit_seconds": q.time_limit_seconds,
                           "points_mode": q.points_mode} for q in quiz.questions]}


@router.post("", status_code=201)
def create(body: QuizIn, host: Host = Depends(current_host), db: Session = Depends(get_db)):
    quiz = Quiz(host_id=host.id, title=body.title, cover_color=body.cover_color,
                visibility=body.visibility, questions=build_questions(body.questions))
    db.add(quiz)
    db.commit()
    return detail(quiz)


@router.get("")
def list_mine(host: Host = Depends(current_host), db: Session = Depends(get_db)):
    quizzes = db.scalars(select(Quiz).where(Quiz.host_id == host.id)
                         .order_by(Quiz.created_at.desc(), Quiz.id.desc()))
    return [{"id": q.id, "title": q.title, "cover_color": q.cover_color, "visibility": q.visibility,
             "created_at": q.created_at, "question_count": len(q.questions)} for q in quizzes]


@router.get("/{quiz_id}")
def read(quiz_id: int, host: Host = Depends(current_host), db: Session = Depends(get_db)):
    return detail(own_quiz(db, quiz_id, host))


@router.put("/{quiz_id}")
def replace(quiz_id: int, body: QuizIn, host: Host = Depends(current_host),
            db: Session = Depends(get_db)):
    quiz = own_quiz(db, quiz_id, host)
    refuse_if_in_play(db, quiz)   # a live game is reading these questions
    quiz.title, quiz.cover_color, quiz.visibility = body.title, body.cover_color, body.visibility
    quiz.questions = build_questions(body.questions)
    db.commit()
    return detail(quiz)


@router.delete("/{quiz_id}", status_code=204)
def delete(quiz_id: int, host: Host = Depends(current_host), db: Session = Depends(get_db)):
    quiz = own_quiz(db, quiz_id, host)
    refuse_if_in_play(db, quiz)
    db.delete(quiz)
    db.commit()
    return Response(status_code=204)
