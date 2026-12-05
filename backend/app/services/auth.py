"""Cadastro, login, sessões e usuário atual."""

import asyncio
import logging
import re
import secrets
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
from app.services import access


INVALID_CREDENTIALS = "Usuário ou senha incorretos."


def user_out(user: User, is_admin: bool) -> UserOut:
    return UserOut(
        id=user.id,
        username=user.username,
        created_at=iso_utc(user.created_at),
        is_admin=is_admin,
        must_change_password=user.must_change_password,
    )


ADMIN_NAME_RE = re.compile(r"^[A-Za-z0-9_.-]{3,32}$")
log = logging.getLogger("kob.auth")


def admin_credential(settings: Settings) -> tuple[str, str] | None:
    """Única regra da conta de administrador: (nome, senha) válidos ou None."""
    if not settings.admin_password:
        return None
    name, password = settings.admin_username, settings.admin_password
    if not ADMIN_NAME_RE.match(name) or not 12 <= len(password) <= 128:
        log.error("KOB_ADMIN_USERNAME ou KOB_ADMIN_PASSWORD inválidos: nome de 3 a 32 caracteres e senha de 12 a 128. Sem administrador.")
        return None
    return name, password


def is_admin(settings: Settings, user: User) -> bool:
    cred = admin_credential(settings)
    return cred is not None and user.username_key == username_key(cred[0])


async def ensure_admin_account(sessionmaker, settings: Settings) -> None:
    """Cria ou sincroniza a conta do administrador (depois das migrações)."""
    cred = admin_credential(settings)
    if cred is None:
        return
    name, password = cred
    key = username_key(name)
    async with sessionmaker() as db:
        user = await db.scalar(select(User).where(User.username_key == key))
        if user is None:
            db.add(
                User(
                    username=name,
                    username_key=key,
                    password_hash=await asyncio.to_thread(hash_password, password),
                    created_at=utcnow(),
                )
            )
            log.info("conta de administrador criada")
        elif await asyncio.to_thread(verify_password, user.password_hash, password):
            return
        else:
            user.password_hash = await asyncio.to_thread(hash_password, password)
            user.must_change_password = False
            await db.execute(delete(Session).where(Session.user_id == user.id))
            log.info("senha do administrador sincronizada")
        await db.commit()


def username_key(username: str) -> str:
    return username.casefold()


async def register_user(
    db: AsyncSession,
    settings: Settings,
    username: str,
    password: str,
    invite_code: str | None = None,
    limiter: LoginRateLimiter | None = None,
    client_key: str = "-",
) -> User:
    if not settings.registration_enabled:
        raise ApiError(403, "registration_disabled", "O cadastro de contas novas está desativado.")
    if await access.get_mode(db, settings) == "invite":
        # O código vem antes do nome: sem ele ninguém sonda nomes existentes.
        if limiter is not None and limiter.is_blocked(client_key):
            raise ApiError(
                429, "too_many_attempts", "Muitas tentativas. Espere alguns minutos e tente de novo."
            )
        if not invite_code or not invite_code.strip():
            raise ApiError(403, "invite_required", "Informe o código de convite para criar a conta.")
        if not await access.code_matches(db, invite_code):
            if limiter is not None:
                limiter.record_failure(client_key)
            raise ApiError(403, "invalid_invite_code", "Código de convite inválido.")
    key = username_key(username)
    taken = await db.scalar(select(User.id).where(User.username_key == key))
    if key == username_key(settings.admin_username):
        taken = taken or -1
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


async def get_session_user(request: Request, db: AsyncSession = Depends(get_db)) -> User:
    """Usuário da sessão válida no cookie, ou 401 not_authenticated (sem bloqueio de troca pendente)."""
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


async def get_current_user(user: User = Depends(get_session_user)) -> User:
    """Dependência das rotas autenticadas: recusa conta com troca de senha pendente."""
    if user.must_change_password:
        raise ApiError(403, "password_change_required", "Escolha uma senha nova para continuar.")
    return user


async def require_admin(
    request: Request, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> User:
    if not is_admin(request.app.state.settings, user):
        raise ApiError(403, "admin_required", "Só o administrador pode fazer isso.")
    return user


TEMP_PASSWORD_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789"  # sem 0 O 1 l I


def new_temporary_password() -> str:
    chars = [secrets.choice(TEMP_PASSWORD_ALPHABET) for _ in range(12)]
    return "-".join("".join(chars[i : i + 4]) for i in (0, 4, 8))


async def change_password(
    db: AsyncSession,
    limiter: LoginRateLimiter,
    user: User,
    current_token: str | None,
    current_password: str,
    new_password: str,
) -> None:
    key = user.username_key
    if limiter.is_blocked(key):
        raise ApiError(
            429, "too_many_attempts", "Muitas tentativas. Espere alguns minutos e tente de novo."
        )
    ok = await asyncio.to_thread(verify_password, user.password_hash, current_password)
    if not ok:
        limiter.record_failure(key)
        raise ApiError(400, "wrong_current_password", "A senha atual está incorreta.")
    if new_password == current_password:
        raise ApiError(400, "same_password", "A senha nova precisa ser diferente da atual.")
    user.password_hash = await asyncio.to_thread(hash_password, new_password)
    user.must_change_password = False
    stmt = delete(Session).where(Session.user_id == user.id)
    if current_token:
        stmt = stmt.where(Session.token_hash != hash_token(current_token))
    await db.execute(stmt)
    limiter.reset(key)
