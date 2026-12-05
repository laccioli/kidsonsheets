"""Cadastro, login, sessões e usuário atual."""

import asyncio
from datetime import timedelta

from fastapi import Depends, Request
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import iso_utc, utcnow
from app.core.config import Settings
from app.core.errors import ApiError
from app.core.security import (
    SESSION_COOKIE,
    LoginRateLimiter,
    hash_password,
    hash_token,
    needs_rehash,
    new_session_token,
    verify_password,
)
from app.db.engine import get_db
from app.db.models import Session, User
from app.schemas.auth import UserOut

INVALID_CREDENTIALS = "Usuário ou senha incorretos."


def user_out(user: User) -> UserOut:
    return UserOut(id=user.id, username=user.username, created_at=iso_utc(user.created_at))


def username_key(username: str) -> str:
    return username.casefold()


async def register_user(db: AsyncSession, settings: Settings, username: str, password: str) -> User:
    if not settings.registration_enabled:
        raise ApiError(403, "registration_disabled", "O cadastro de contas novas está desativado.")
    key = username_key(username)
    taken = await db.scalar(select(User.id).where(User.username_key == key))
    if taken is not None:
        raise ApiError(409, "username_taken", "Este nome de usuário já está em uso.")
    password_hash = await asyncio.to_thread(hash_password, password)
    user = User(username=username, username_key=key, password_hash=password_hash, created_at=utcnow())
    db.add(user)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise ApiError(409, "username_taken", "Este nome de usuário já está em uso.") from None
    return user


async def authenticate(
    db: AsyncSession, limiter: LoginRateLimiter, username: str, password: str
) -> User:
    key = username_key(username)
    if limiter.is_blocked(key):
        raise ApiError(
            429, "too_many_attempts", "Muitas tentativas de login. Espere alguns minutos e tente de novo."
        )
    user = await db.scalar(select(User).where(User.username_key == key))
    ok = await asyncio.to_thread(verify_password, user.password_hash if user else None, password)
    if user is None or not ok:
        limiter.record_failure(key)
        raise ApiError(401, "invalid_credentials", INVALID_CREDENTIALS)
    limiter.reset(key)
    if needs_rehash(user.password_hash):
        user.password_hash = await asyncio.to_thread(hash_password, password)
    return user


async def create_session(db: AsyncSession, settings: Settings, user: User) -> str:
    """Grava a sessão (só o hash do token) e devolve o token puro para o cookie."""
    now = utcnow()
    await db.execute(delete(Session).where(Session.user_id == user.id, Session.expires_at <= now))
    token = new_session_token()
    db.add(
        Session(
            token_hash=hash_token(token),
            user_id=user.id,
            created_at=now,
            expires_at=now + timedelta(days=settings.session_days),
        )
    )
    await db.flush()
    return token


async def delete_session(db: AsyncSession, token: str | None) -> None:
    if token:
        await db.execute(delete(Session).where(Session.token_hash == hash_token(token)))


async def get_current_user(request: Request, db: AsyncSession = Depends(get_db)) -> User:
    """Dependência: usuário da sessão válida no cookie, ou 401 not_authenticated."""
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        user = await db.scalar(
            select(User)
            .join(Session, Session.user_id == User.id)
            .where(Session.token_hash == hash_token(token), Session.expires_at > utcnow())
        )
        if user is not None:
            return user
    raise ApiError(401, "not_authenticated", "Entre na sua conta para continuar.")
