import secrets
import time
from collections import deque
from datetime import datetime, timedelta, timezone
from typing import Literal

import bcrypt
import jwt
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, EmailStr, field_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from config import JWT_SECRET
from db import get_db
from models import Host

router = APIRouter()
bearer = HTTPBearer(auto_error=False)
TOKEN_LIFE = timedelta(hours=12)
# Checked when the email is unknown, so both failures take about as long
_DUMMY_HASH = bcrypt.hashpw(b"not-a-real-password", bcrypt.gensalt())


class Credentials(BaseModel):
    email: EmailStr
    password: str

    @field_validator("email")
    @classmethod
    def lowercase(cls, value):
        return value.lower()


class NewAccount(Credentials):
    role: Literal["teacher", "student"] = "teacher"
    name: str | None = None

    @field_validator("name")
    @classmethod
    def tidy_name(cls, value):
        value = " ".join((value or "").split())
        if len(value) > 20:
            raise ValueError("Use 20 characters or fewer for your name.")
        return value or None

    @field_validator("password")
    @classmethod
    def usable_length(cls, value):
        # bcrypt only reads the first 72 bytes, so longer passwords are refused, not cut short
        if len(value) < 8 or len(value.encode()) > 72:
            raise ValueError("Use between 8 and 72 characters.")
        return value


def make_token(host_id):
    return jwt.encode({"sub": str(host_id), "exp": datetime.now(timezone.utc) + TOKEN_LIFE},
                      JWT_SECRET, algorithm="HS256")


def host_from_token(db, token):
    """The Host a valid token belongs to, otherwise None."""
    try:
        claims = jwt.decode(token, JWT_SECRET, algorithms=["HS256"],
                            options={"require": ["sub", "exp"]})
        return db.get(Host, int(claims["sub"]))
    except (jwt.PyJWTError, ValueError, TypeError):
        return None


def current_account(credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
                    db: Session = Depends(get_db)) -> Host:
    """Any logged-in account, teacher or student."""
    account = host_from_token(db, credentials.credentials) if credentials else None
    if account is None:
        raise HTTPException(401, "Log in to continue.", headers={"WWW-Authenticate": "Bearer"})
    return account


def current_host(account: Host = Depends(current_account)) -> Host:
    """Teachers only: quizzes and rooms belong to the teacher in the token."""
    if account.role != "teacher":
        raise HTTPException(403, "That’s for teacher accounts. Log in with a teacher account.")
    return account


def current_student(account: Host = Depends(current_account)) -> Host:
    if account.role != "student":
        raise HTTPException(403, "That’s for student accounts.")
    return account


def profile(account):
    return {"id": account.id, "email": account.email, "role": account.role,
            "name": account.name or account.email.split("@")[0][:20], "coins": account.coins, "skin": account.skin}


@router.post("/signup", status_code=201)
def signup(body: NewAccount, db: Session = Depends(get_db)):
    taken = HTTPException(409, "That email is already registered.")
    if db.scalar(select(Host).where(Host.email == body.email)):
        raise taken
    host = Host(email=body.email, role=body.role, name=body.name,
                password_hash=bcrypt.hashpw(body.password.encode(), bcrypt.gensalt()).decode())
    db.add(host)
    try:
        db.commit()
    except IntegrityError:   # two sign-ups at the same moment
        raise taken
    return profile(host)


@router.post("/login")
def login(body: Credentials, db: Session = Depends(get_db)):
    host = db.scalar(select(Host).where(Host.email == body.email))
    password = body.password.encode()[:72]
    stored = host.password_hash.encode() if host else _DUMMY_HASH
    if not bcrypt.checkpw(password, stored) or host is None or len(body.password.encode()) > 72:
        raise HTTPException(401, "Wrong email or password.")
    return {"access_token": make_token(host.id), "token_type": "bearer", **profile(host)}


guest_starts = deque()
GUESTS_PER_MINUTE = 30


@router.post("/guest", status_code=201)
def guest(db: Session = Depends(get_db)):
    """Host without an account, like Kahoot or Blooket: a throwaway teacher account made on the spot."""
    now = time.monotonic()
    while guest_starts and now - guest_starts[0] >= 60:
        guest_starts.popleft()
    if len(guest_starts) >= GUESTS_PER_MINUTE:
        raise HTTPException(429, "Lots of people are starting games. Try again in a moment.")
    guest_starts.append(now)
    host = Host(email=f"guest-{secrets.token_hex(8)}@guest.invalid", role="teacher", name="Guest",
                password_hash=bcrypt.hashpw(secrets.token_bytes(24), bcrypt.gensalt()).decode())
    db.add(host)
    db.commit()
    return {"access_token": make_token(host.id), "token_type": "bearer", **profile(host)}


@router.get("/me")
def me(account: Host = Depends(current_account)):
    return profile(account)
