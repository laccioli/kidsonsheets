"""Porta de entrada das conexões ao vivo da mesa: origem, sessão e vínculo com a mesa.

Toda a decisão de quem entra fica aqui. O resto da conexão ao vivo não lê cookie nem banco,
e o nome que os outros veem é sempre achado aqui, nunca recebido de quem conecta.
"""

from dataclasses import dataclass
from urllib.parse import urlsplit

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
from starlette.websockets import WebSocket

from app.core.clock import utcnow
from app.core.security import SESSION_COOKIE, hash_token
from app.db.models import CampaignMember, Session, Sheet, User

MAX_NAME_CHARS = 60


@dataclass(frozen=True)
class Guest:
    """Quem foi aceito na conexão ao vivo de uma mesa."""

    user_id: int
    name: str


def same_origin(websocket: WebSocket) -> bool:
    """Só uma página do próprio site abre a conexão; pedido sem origem, ou de outro site, é recusado."""
    origin = websocket.headers.get("origin", "")
    try:
        asked = urlsplit(origin).netloc.lower()
    except ValueError:
        return False
    if not asked:
        return False
    served = {
        websocket.headers.get("host", "").strip().lower(),
        websocket.headers.get("x-forwarded-host", "").split(",")[0].strip().lower(),
    }
    served.discard("")
    return asked in served


def session_token(websocket: WebSocket) -> str | None:
    return websocket.cookies.get(SESSION_COOKIE)


async def admit(
    sessionmaker: async_sessionmaker[AsyncSession],
    token: str | None,
    campaign_id: int,
    *,
    gm_only: bool = False,
) -> Guest | None:
    """Sessão válida, sem troca de senha pendente, de alguém que é da mesa; senão, None.

    Com `gm_only`, só o mestre da mesa entra.

    Abre e fecha a própria sessão de banco: a conexão ao vivo dura muito e não pode segurar uma.
    """
    if not token:
        return None
    async with sessionmaker() as db:
        user = await db.scalar(
            select(User)
            .join(Session, Session.user_id == User.id)
            .where(Session.token_hash == hash_token(token), Session.expires_at > utcnow())
        )
        if user is None or user.must_change_password:
            return None
        role = await db.scalar(
            select(CampaignMember.role).where(
                CampaignMember.campaign_id == campaign_id, CampaignMember.user_id == user.id
            )
        )
        if role is None or (gm_only and role != "gm"):
            return None
        names = await db.scalars(
            select(Sheet.name)
            .where(Sheet.owner_id == user.id, Sheet.campaign_id == campaign_id)
            .order_by(Sheet.id)
        )
        name = next((clean for raw in names if (clean := (raw or "").strip())), user.username.strip())
        return Guest(user_id=user.id, name=name[:MAX_NAME_CHARS].rstrip())
