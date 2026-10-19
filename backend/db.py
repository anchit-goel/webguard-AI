"""Database engine and short-lived session factory."""

from contextlib import contextmanager

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from backend.config import Settings


class Base(DeclarativeBase):
    pass


def make_engine(database_url: str):
    engine = create_engine(database_url, future=True)
    if engine.dialect.name == "sqlite":
        @event.listens_for(engine, "connect")
        def enable_foreign_keys(connection, _record):
            cursor = connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()
    return engine


def make_session_factory(engine):
    return sessionmaker(engine, expire_on_commit=False)


settings = Settings.from_env()
engine = make_engine(settings.database_url)
SessionLocal = make_session_factory(engine)


@contextmanager
def session_scope(factory=SessionLocal):
    with factory() as session:
        try:
            yield session
            session.commit()
        except Exception:
            session.rollback()
            raise
