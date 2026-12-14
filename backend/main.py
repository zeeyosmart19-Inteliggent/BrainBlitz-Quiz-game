"""BrainBlitz backend. Run from this folder:  .venv/bin/uvicorn main:app --reload"""
import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

import auth
import discover
import progress
import shop
import live
import models  # noqa: F401  (registers the tables)
import quizzes
import results
import rooms
from config import ALLOWED_ORIGINS
from db import Base, engine


@asynccontextmanager
async def lifespan(_):
    try:
        Base.metadata.create_all(engine)    # creates missing tables; never alters existing ones
    except Exception as error:
        # Driver messages can quote parts of the address, so only the error type is shown
        raise RuntimeError(f"Could not reach the database ({type(error).__name__}).") from None
    add_missing_columns()
    yield


def add_missing_columns():
    """create_all never alters existing tables, so a database made before accounts had roles gets them here."""
    from sqlalchemy import inspect
    wanted = {"hosts": [("role", "VARCHAR(7) NOT NULL DEFAULT 'teacher'"), ("name", "VARCHAR(20)"),
                       ("coins", "INTEGER NOT NULL DEFAULT 0"), ("skin", "VARCHAR(32)")],
              "players": [("account_id", "INTEGER REFERENCES hosts(id) ON DELETE SET NULL")]}
    have = inspect(engine)
    with engine.begin() as connection:
        for table, columns in wanted.items():
            existing = {c["name"] for c in have.get_columns(table)}
            for name, ddl in columns:
                if name not in existing:
                    connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))


app = FastAPI(title="BrainBlitz", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=ALLOWED_ORIGINS,
                   allow_methods=["GET", "POST", "PUT", "DELETE"],
                   allow_headers=["Authorization", "Content-Type", "X-Player-Id"],
                   expose_headers=["Content-Disposition"])
for module in (auth, quizzes, rooms, results, live, progress, discover, shop):
    app.include_router(module.router)


@app.exception_handler(RequestValidationError)
async def invalid_request(_, error):
    # FastAPI's default reply repeats what was sent, passwords included
    return JSONResponse({"detail": [{k: e[k] for k in ("loc", "msg", "type")} for e in error.errors()]},
                        status_code=422)


@app.exception_handler(SQLAlchemyError)
async def database_error(_, error):
    logging.getLogger("uvicorn.error").error("Database error: %s", type(error).__name__)
    return JSONResponse({"detail": "Something went wrong. Please try again."}, status_code=500)


@app.get("/health")
def health():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except Exception:                   # no details: they could include the database address
        return JSONResponse({"status": "error", "database": "unreachable"}, status_code=503)
    return {"status": "ok", "database": "connected"}


# Local play only: when SERVE_FRONTEND=1 the server also serves the pages, so one address
# (http://localhost:8000) works for the host tab and the join tab. Railway also sets it, so one service
# serves the pages and the API from the same address (no CORS, no separate frontend host).
if os.environ.get("SERVE_FRONTEND") == "1":
    from pathlib import Path

    from fastapi.responses import FileResponse, Response

    _root = Path(__file__).resolve().parent.parent
    _kinds = {".html": "text/html", ".js": "text/javascript", ".css": "text/css"}

    @app.get("/lan", include_in_schema=False)
    def _lan():
        """This computer's address on the Wi-Fi, so the lobby QR code opens on phones (they can't reach 'localhost')."""
        import socket

        if os.environ.get("RAILWAY_ENVIRONMENT"):          # online, the page's own address is already public
            return {"ip": None}
        probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            probe.connect(("10.255.255.255", 1))  # no packet is sent; it just picks the Wi-Fi interface
            return {"ip": probe.getsockname()[0]}
        except OSError:
            return {"ip": None}
        finally:
            probe.close()

    @app.get("/config.js", include_in_schema=False)
    def _config_js():
        return Response("window.BRAINBLITZ_API = location.origin;", media_type="text/javascript")

    @app.get("/{name:path}", include_in_schema=False)
    def _page(name: str):
        # Any page, script or stylesheet sitting in the project folder (flat names only), so a new page
        # never needs a server change. Everything else, including the backend folder, is a friendly 404.
        name = name or "index.html"
        path = _root / name
        if "/" not in name and path.suffix in _kinds and path.is_file():
            return FileResponse(path, headers={"Cache-Control": "no-store"})
        return Response("<!doctype html><meta charset=utf-8><title>Not found</title>"
                        "<body style='font:18px system-ui;padding:48px;text-align:center'>"
                        "<h1>Page not found</h1><p><a href='/'>Back to BrainBlitz</a></p>",
                        status_code=404, media_type="text/html")
