"""Local user provisioning and hashed, expiring opaque bearer sessions."""

import argparse
from datetime import timedelta, timezone
import getpass
import hashlib
import secrets

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError
from sqlalchemy import select

from backend.db import SessionLocal
from backend.models import LoginAttempt, SessionToken, User, now


HASHER = PasswordHasher()
SESSION_HOURS = 12
MAX_FAILURES = 5
LOCK_MINUTES = 15


def provision_user(factory, username, password):
    if not username or len(username) > 100 or not password or len(password) < 12:
        raise ValueError("Username is required and password must be at least 12 characters")
    with factory.begin() as db:
        if db.scalar(select(User.id).where(User.username == username)):
            raise ValueError("Username already exists")
        user = User(username=username, password_hash=HASHER.hash(password))
        db.add(user)
        db.flush()
        return user.id


def _aware(value):
    return value.replace(tzinfo=timezone.utc) if value and value.tzinfo is None else value


def authenticate(factory, username, password):
    with factory.begin() as db:
        attempt = db.get(LoginAttempt, username)
        if attempt and attempt.locked_until and _aware(attempt.locked_until) > now():
            return None, "locked"
        user = db.scalar(select(User).where(User.username == username))
        valid = False
        if user:
            try:
                valid = HASHER.verify(user.password_hash, password)
            except (VerifyMismatchError, VerificationError):
                pass
        if not valid:
            if attempt is None:
                attempt = LoginAttempt(username=username, failures=0)
                db.add(attempt)
            attempt.failures += 1
            attempt.updated_at = now()
            if attempt.failures >= MAX_FAILURES:
                attempt.locked_until = now() + timedelta(minutes=LOCK_MINUTES)
            return None, "invalid"
        if attempt:
            db.delete(attempt)
        raw = secrets.token_urlsafe(32)
        token = SessionToken(user_id=user.id, token_hash=hashlib.sha256(raw.encode()).hexdigest(), expires_at=now() + timedelta(hours=SESSION_HOURS))
        db.add(token)
        db.flush()
        return {"access_token": raw, "token_type": "bearer", "expires_at": token.expires_at, "user": {"id": user.id, "username": user.username}}, None


def resolve_token(db, raw):
    if not raw:
        return None
    digest = hashlib.sha256(raw.encode()).hexdigest()
    token = db.scalar(select(SessionToken).where(SessionToken.token_hash == digest))
    if token is None or _aware(token.expires_at) <= now():
        return None
    return db.get(User, token.user_id)


def revoke_token(factory, raw):
    digest = hashlib.sha256(raw.encode()).hexdigest()
    with factory.begin() as db:
        token = db.scalar(select(SessionToken).where(SessionToken.token_hash == digest))
        if token:
            db.delete(token)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Provision a local WebGuard analyst user")
    parser.add_argument("command", choices=["create-user"])
    parser.add_argument("username")
    args = parser.parse_args()
    password = getpass.getpass("Password (at least 12 characters): ")
    confirmation = getpass.getpass("Confirm password: ")
    if password != confirmation:
        parser.error("Passwords do not match")
    user_id = provision_user(SessionLocal, args.username, password)
    print(f"Created user {args.username} ({user_id})")
