"""Datas em UTC: gravadas sem fuso no SQLite e expostas em ISO 8601 com `Z`."""

from datetime import UTC, datetime


def utcnow() -> datetime:
    """Agora em UTC, sem fuso (o SQLite guarda datas sem fuso; tudo aqui é UTC)."""
    return datetime.now(UTC).replace(tzinfo=None)


def iso_utc(value: datetime) -> str:
    """`2026-12-04T13:05:00Z` (precisão de segundos, como no contrato)."""
    if value.tzinfo is not None:
        value = value.astimezone(UTC).replace(tzinfo=None)
    return value.replace(microsecond=0).isoformat() + "Z"
