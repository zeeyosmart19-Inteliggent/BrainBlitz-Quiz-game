import secrets
import time
from collections import defaultdict, deque
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

import live
import modes
from auth import bearer, current_host, host_from_token
from shop import allowed_skins, CATALOG
from blitz_racer import assign_car, initial_mode_state
from db import SessionLocal, get_db
from models import GameRoom, Host, Player
from quizzes import own_quiz
from results import archive

router = APIRouter(prefix="/rooms")
MIN_PLAYERS = 1
MAX_PLAYERS = 100
JOINS_PER_MINUTE = 60          # per PIN: room for a big class plus some retries
join_attempts = defaultdict(deque)


def limit_joins(pin: str):
    """Counts every attempt, successful or not. In memory, like the live game: one worker."""
    now = time.monotonic()
    if len(join_attempts) > 10_000:    # made-up PINs mustn't grow this forever
        for key in [k for k, q in join_attempts.items() if not q or now - q[-1] >= 60]:
            del join_attempts[key]
    attempts = join_attempts[pin[:12]]
    while attempts and now - attempts[0] >= 60:
        attempts.popleft()
    if len(attempts) >= JOINS_PER_MINUTE:
        wait = int(60 - (now - attempts[0])) + 1
        raise HTTPException(429, "Too many people are joining at once. Try again in a moment.",
                            headers={"Retry-After": str(wait)})
    attempts.append(now)


def new_pin():
    return str(secrets.randbelow(900_000) + 100_000)


class RoomIn(BaseModel):
    quiz_id: int
    mode: Literal["classic", "blitz_racer", "crypto_crunch", "fishy_blob", "gold_rush", "tower_defense",
                  "cafe_rush", "boss_brawl", "last_blob", "team_battle"] = "classic"


class JoinIn(BaseModel):
    nickname: str
    avatar: str = Field(min_length=1, max_length=32)

    @field_validator("nickname")
    @classmethod
    def usable(cls, value):
        value = " ".join(value.split())
        if not 1 <= len(value) <= 20:
            raise ValueError("Pick a nickname of 1 to 20 characters.")
        return value


def live_room(db, pin, lock=False):
    query = select(GameRoom).where(GameRoom.pin == pin, GameRoom.status != "ended")
    room = db.scalar(query.with_for_update() if lock else query)
    if room is None:
        raise HTTPException(404, "Hmm, we can’t find that game.")
    return room


def hosted_room(db, pin, host):
    room = live_room(db, pin, lock=True)
    if room.host_id != host.id:
        raise HTTPException(404, "Hmm, we can’t find that game.")
    return room


@router.post("", status_code=201)
def create_room(body: RoomIn, host: Host = Depends(current_host), db: Session = Depends(get_db)):
    quiz = own_quiz(db, body.quiz_id, host)
    host_id, quiz_id = host.id, quiz.id
    for _ in range(50):
        pin = new_pin()
        if db.scalar(select(GameRoom.id).where(GameRoom.pin == pin, GameRoom.status != "ended")):
            continue
        room = GameRoom(pin=pin, quiz_id=quiz_id, host_id=host_id, mode=body.mode,
                        mode_state=modes.start_state(body.mode) or initial_mode_state(body.mode))
        db.add(room)
        try:
            db.commit()
        except IntegrityError:          # someone took this PIN a moment ago
            db.rollback()
            continue
        return {"room_id": room.id, "pin": room.pin, "mode": room.mode}
    raise HTTPException(503, "Couldn’t find a free PIN. Please try again.")


@router.post("/{pin}/join", status_code=201, dependencies=[Depends(limit_joins)])
def join(pin: str, body: JoinIn, credentials=Depends(bearer), db: Session = Depends(get_db)):
    room = live_room(db, pin, lock=True)     # joins to one room take turns
    # Like Kahoot and Blooket, anyone can still join a game that is under way (they start from zero), until it is over.
    late_ok = not room.mode_state.get("over")
    if room.status != "lobby" and not late_ok:
        raise HTTPException(409, "This game has already started.")
    taken = HTTPException(409, "That nickname is taken. Try another.")
    key = body.nickname.casefold()
    players = list(db.scalars(select(Player).where(Player.room_id == room.id)))
    if any(p.nickname_key == key for p in players):
        raise taken
    if len(players) >= MAX_PLAYERS:
        raise HTTPException(409, "Game is full.")
    joined_index = 0 if room.status == "lobby" else room.current_question_index + (room.status == "reveal")
    account = host_from_token(db, credentials.credentials) if credentials else None
    # A skin from the shop can only be worn by someone who owns it (guests get the free starter skins)
    if body.avatar in CATALOG and body.avatar not in allowed_skins(db, account):
        raise HTTPException(403, "That skin isn’t unlocked yet. Get it in the Shop.")
    player = Player(account_id=account.id if account and account.role == "student" else None,
                    joined_index=joined_index, room_id=room.id, nickname=body.nickname, nickname_key=key, avatar=body.avatar,
                    car=assign_car(room.mode, [p.car for p in players]))
    db.add(player)
    try:
        if modes.is_mode(room.mode):
            db.flush()                                   # the player needs an id first
            room.mode_state = modes.on_join(room, player)
        db.commit()
    except IntegrityError:
        raise taken
    return {"player_id": player.id, "car": player.car}


class AvatarIn(BaseModel):
    avatar: str = Field(min_length=1, max_length=32)


@router.post("/{pin}/avatar")
async def change_avatar(pin: str, body: AvatarIn, x_player_id: str | None = Header(None),
                        credentials=Depends(bearer)):
    """Wear a skin you just bought while waiting in the lobby."""
    with SessionLocal() as db:
        room = live_room(db, pin)
        player = db.get(Player, x_player_id) if x_player_id else None
        if player is None or player.room_id != room.id:
            raise HTTPException(404, "Hmm, we can’t find you in that game.")
        if room.status != "lobby":
            raise HTTPException(409, "You can change your look until the game starts.")
        account = host_from_token(db, credentials.credentials) if credentials else None
        if body.avatar in CATALOG and body.avatar not in allowed_skins(db, account):
            raise HTTPException(403, "That skin isn’t unlocked yet. Get it in the Shop.")
        player.avatar = body.avatar
        room_id, nickname = room.id, player.nickname
        db.commit()
    await live.broadcast(room_id, {"type": "player_avatar", "nickname": nickname, "avatar": body.avatar})
    return {"avatar": body.avatar}


@router.get("/{pin}")
def read_room(pin: str, db: Session = Depends(get_db)):
    room = live_room(db, pin)
    players = db.scalars(select(Player).where(Player.room_id == room.id))
    # No player ids here: anyone with the PIN can call this
    return {"pin": room.pin, "status": room.status, "mode": room.mode,
            "current_question_index": room.current_question_index,
            "players": [{"nickname": p.nickname, "avatar": p.avatar, "score": p.score,
                         "connected": p.connected, "car": p.car} for p in players]}


# The three host actions below are async so they can safely drive the live game.

@router.post("/{pin}/start")
async def start(pin: str, host: Host = Depends(current_host)):
    with SessionLocal() as db:
        room_id = hosted_room(db, pin, host).id
    async with live.locks[room_id]:
        with SessionLocal() as db:
            room = hosted_room(db, pin, host)
            if room.status != "lobby":
                raise HTTPException(409, "This game has already started.")
            if len(live.players_of(db, room)) < MIN_PLAYERS:
                raise HTTPException(400, f"You need at least {MIN_PLAYERS} players to start.")
            if not live.questions_of(db, room):
                raise HTTPException(409, "This quiz has no questions.")
            room.status, room.current_question_index = "question", 0
            if modes.is_mode(room.mode):
                room.mode_state = modes.on_start(room, live.players_of(db, room), len(live.questions_of(db, room)))
            db.commit()
        if modes.is_mode(room.mode):
            import paced
            await paced.start(room_id)             # every player gets their own first question
        else:
            await live.begin_question(room_id)
    return {"status": "question", "current_question_index": 0}


async def finish(room_id):
    live.forget(room_id)
    await live.broadcast(room_id, {"type": "game_over"})


@router.post("/{pin}/next")
async def next_question(pin: str, host: Host = Depends(current_host)):
    with SessionLocal() as db:
        room_id = hosted_room(db, pin, host).id
    async with live.locks[room_id]:
        await live.settle_round(room_id)      # open picks are made for slow players, waves attack, and so on
        with SessionLocal() as db:
            room = hosted_room(db, pin, host)
            if modes.is_mode(room.mode):
                raise HTTPException(409, "In this mode players move on by themselves.")
            # "question" with no timer means the server restarted mid-question
            stranded = room.status == "question" and room_id not in live.open_questions
            if room.status != "reveal" and not stranded:
                raise HTTPException(409, "Wait for the answer to be revealed.")
            index = room.current_question_index + 1
            over = index >= len(live.questions_of(db, room)) or room.mode_state.get("over")
            if over:
                result_id = archive(db, room)
                room.status = "ended"
            else:
                room.status, room.current_question_index = "question", index
            db.commit()
        if over:
            await finish(room_id)
            return {"status": "ended", "game_result_id": result_id}
        await live.begin_question(room_id)
    return {"status": "question", "current_question_index": index}


@router.post("/{pin}/end")
async def end(pin: str, host: Host = Depends(current_host)):
    """Ends the game and archives it. A room still in the lobby is just closed."""
    with SessionLocal() as db:
        room_id = hosted_room(db, pin, host).id
    async with live.locks[room_id]:
        with SessionLocal() as db:
            room = hosted_room(db, pin, host)
            result_id = archive(db, room)
            room.status = "ended"
            db.commit()
        await finish(room_id)
    return {"status": "ended", "game_result_id": result_id}
