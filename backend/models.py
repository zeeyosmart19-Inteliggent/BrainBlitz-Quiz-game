import uuid
from datetime import datetime, timezone

from sqlalchemy import JSON, ForeignKey, Index, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from db import Base

Json = JSON().with_variant(JSONB(), "postgresql")


def utcnow():
    """UTC without a zone, to match plain "timestamp" columns."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Host(Base):
    __tablename__ = "hosts"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str]
    # One table for every account. "teacher" can host; "student" can join and keeps progress.
    role: Mapped[str] = mapped_column(String(7), default="teacher", server_default="teacher")
    name: Mapped[str | None] = mapped_column(String(20))
    coins: Mapped[int] = mapped_column(default=0, server_default="0")
    skin: Mapped[str | None] = mapped_column(String(32))     # the profile picture they chose
    created_at: Mapped[datetime] = mapped_column(default=utcnow)


class OwnedSkin(Base):
    """A skin bought in the shop. The database refuses to sell the same skin to the same account twice."""
    __tablename__ = "owned_skins"
    id: Mapped[int] = mapped_column(primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("hosts.id", ondelete="CASCADE"), index=True)
    skin_id: Mapped[str] = mapped_column(String(32))
    price_paid: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    __table_args__ = (UniqueConstraint("account_id", "skin_id"),)


class Quiz(Base):
    __tablename__ = "quizzes"
    id: Mapped[int] = mapped_column(primary_key=True)
    host_id: Mapped[int] = mapped_column(ForeignKey("hosts.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(80))
    cover_color: Mapped[str] = mapped_column(String(7))
    visibility: Mapped[str] = mapped_column(String(7))
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    questions: Mapped[list["Question"]] = relationship(order_by="Question.position",
                                                       cascade="all, delete-orphan")


class Question(Base):
    __tablename__ = "questions"
    id: Mapped[int] = mapped_column(primary_key=True)
    quiz_id: Mapped[int] = mapped_column(ForeignKey("quizzes.id", ondelete="CASCADE"), index=True)
    position: Mapped[int]
    text: Mapped[str] = mapped_column(String(160))
    type: Mapped[str] = mapped_column(String(10))            # quiz / true_false / poll
    answers: Mapped[list] = mapped_column(Json)              # up to 4 strings
    correct_index: Mapped[int | None]                        # None only for polls
    time_limit_seconds: Mapped[int]
    points_mode: Mapped[str] = mapped_column(String(8))      # standard / double


class GameRoom(Base):
    __tablename__ = "game_rooms"
    id: Mapped[int] = mapped_column(primary_key=True)
    pin: Mapped[str] = mapped_column(String(6), index=True)
    # Kept (as null) if the quiz is later deleted, so past games survive
    quiz_id: Mapped[int | None] = mapped_column(ForeignKey("quizzes.id", ondelete="SET NULL"))
    host_id: Mapped[int] = mapped_column(ForeignKey("hosts.id", ondelete="CASCADE"))
    status: Mapped[str] = mapped_column(String(11), default="lobby")
    current_question_index: Mapped[int | None]
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    mode: Mapped[str] = mapped_column(String(20), default="classic", server_default="classic")
    mode_state: Mapped[dict] = mapped_column(Json, default=dict, server_default=text("'{}'"))

    # A PIN only has to be unique among rooms that haven't ended
    __table_args__ = (Index("one_live_room_per_pin", "pin", unique=True,
                            postgresql_where=text("status <> 'ended'"),
                            sqlite_where=text("status <> 'ended'")),)


class Player(Base):
    __tablename__ = "players"
    # Random, not 1, 2, 3: knowing the id is what lets a browser play as this player
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    room_id: Mapped[int] = mapped_column(ForeignKey("game_rooms.id", ondelete="CASCADE"), index=True)
    nickname: Mapped[str] = mapped_column(String(20))
    nickname_key: Mapped[str] = mapped_column(String(60))    # case-insensitive form
    avatar: Mapped[str] = mapped_column(String(32))
    score: Mapped[int] = mapped_column(default=0)
    streak: Mapped[int] = mapped_column(default=0)
    connected: Mapped[bool] = mapped_column(default=False)
    joined_index: Mapped[int] = mapped_column(default=0)    # first question a late joiner could answer
    car: Mapped[str | None] = mapped_column(String(10))
    finished_at: Mapped[datetime | None]
    # Set when a logged-in student joined, so the game counts toward their progress
    account_id: Mapped[int | None] = mapped_column(ForeignKey("hosts.id", ondelete="SET NULL"), index=True)
    __table_args__ = (UniqueConstraint("room_id", "nickname_key"),)


class AnswerLog(Base):
    __tablename__ = "answers_log"
    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey("game_rooms.id", ondelete="CASCADE"), index=True)
    player_id: Mapped[str] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"))
    question_id: Mapped[int | None] = mapped_column(ForeignKey("questions.id", ondelete="SET NULL"))
    chosen_index: Mapped[int]
    server_elapsed_ms: Mapped[int]
    points_awarded: Mapped[int]
    answered_at: Mapped[datetime]
    # The database itself refuses a second answer to the same question
    __table_args__ = (UniqueConstraint("player_id", "question_id"),)


class GameResult(Base):
    """One row per finished game. A snapshot, so later quiz edits can't change a report."""
    __tablename__ = "game_results"
    id: Mapped[int] = mapped_column(primary_key=True)
    room_id: Mapped[int] = mapped_column(ForeignKey("game_rooms.id", ondelete="CASCADE"), unique=True)
    host_id: Mapped[int] = mapped_column(ForeignKey("hosts.id", ondelete="CASCADE"), index=True)
    quiz_id: Mapped[int | None] = mapped_column(ForeignKey("quizzes.id", ondelete="SET NULL"))
    title: Mapped[str] = mapped_column(String(80))
    mode: Mapped[str] = mapped_column(String(20))
    player_count: Mapped[int]
    avg_score: Mapped[int | None]
    avg_accuracy: Mapped[int | None]
    data: Mapped[dict] = mapped_column(Json)
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
