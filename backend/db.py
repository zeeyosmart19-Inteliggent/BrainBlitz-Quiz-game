from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from config import DATABASE_URL

SQLITE = DATABASE_URL.startswith("sqlite")   # used by the tests only

try:
    # hide_parameters keeps stored values (password hashes included) out of error logs
    engine = create_engine(DATABASE_URL, pool_pre_ping=True, hide_parameters=True,
                           connect_args={"check_same_thread": False} if SQLITE else {})
except Exception:
    # SQLAlchemy's own message quotes the whole address, password and all
    raise RuntimeError("DATABASE_URL could not be read. Check its format.") from None
if SQLITE:
    @event.listens_for(engine, "connect")
    def _enforce_foreign_keys(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")

SessionLocal = sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    with SessionLocal() as db:
        yield db
