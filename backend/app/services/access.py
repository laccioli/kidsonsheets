"""Acesso ao cadastro: modo aberto ou fechado e código de convite (guardados em app_settings)."""

import hmac
import logging
import secrets

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.db.models import AppSetting

log = logging.getLogger("kob.access")

MODE_KEY = "registration_mode"
CODE_KEY = "invite_code"
MODES = ("invite", "open")
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"  # sem 0 O 1 I L


def new_invite_code() -> str:
    chars = [secrets.choice(CODE_ALPHABET) for _ in range(8)]
    return f"KIDS-{''.join(chars[:4])}-{''.join(chars[4:])}"


def normalize_code(code: str) -> str:
    return "".join(ch for ch in code if ch not in " -\t\n").casefold()


async def _get(db: AsyncSession, key: str) -> str | None:
    return await db.scalar(select(AppSetting.value).where(AppSetting.key == key))


async def _put(db: AsyncSession, key: str, value: str) -> None:
    row = await db.get(AppSetting, key)
    if row is None:
        db.add(AppSetting(key=key, value=value))
    else:
        row.value = value
    await db.flush()


async def get_mode(db: AsyncSession, settings: Settings) -> str:
    value = await _get(db, MODE_KEY)
    if value in MODES:
        return value
    return settings.registration_default_mode if settings.registration_default_mode in MODES else "invite"


async def set_mode(db: AsyncSession, mode: str) -> None:
    await _put(db, MODE_KEY, mode)


async def get_code(db: AsyncSession) -> str:
    code = await _get(db, CODE_KEY)
    if code is None:
        code = new_invite_code()
        await _put(db, CODE_KEY, code)
    return code


async def rotate_code(db: AsyncSession) -> str:
    code = new_invite_code()
    await _put(db, CODE_KEY, code)
    return code


async def code_matches(db: AsyncSession, given: str) -> bool:
    expected = normalize_code(await get_code(db))
    return hmac.compare_digest(normalize_code(given).encode(), expected.encode())


async def ensure_invite_code(sessionmaker) -> None:
    """Na subida: gera o código só quando ainda não existe."""
    async with sessionmaker() as db:
        if await _get(db, CODE_KEY) is None:
            await _put(db, CODE_KEY, new_invite_code())
            await db.commit()
            log.info("código de convite gerado")
