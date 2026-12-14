"""Settings come from the environment (or backend/.env). Nothing secret is written in code."""
import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).with_name(".env"))


def _required(name):
    value = os.environ.get(name)
    if not value:
        raise RuntimeError(f"{name} is not set. Copy .env.example to .env and fill it in.")
    return value


def database_url():
    url = _required("DATABASE_URL")
    # Hosts such as Neon and Supabase hand out postgres:// URLs; we use the psycopg 3 driver
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


def jwt_secret():
    secret = _required("JWT_SECRET")
    if len(secret) < 32 or secret.startswith("replace-with"):
        raise RuntimeError("JWT_SECRET must be a random string of at least 32 characters.")
    return secret


def allowed_origins():
    """Web addresses allowed to call this API from a browser, comma separated. Not secret."""
    return [o.strip().rstrip("/") for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()]


ALLOWED_ORIGINS = allowed_origins()
DATABASE_URL = database_url()
JWT_SECRET = jwt_secret()
