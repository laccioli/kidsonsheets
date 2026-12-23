"""Avisos ao vivo da mesa: diz a quem está conectado que há rolagem nova, e mais nada.

Pela conexão vai só o id da rolagem mais nova; o conteúdo é buscado pela rota de rolagens, que
tem a própria autorização. Quem pode entrar é decidido em `board_gate`: aqui não se lê cookie
nem banco. Tudo em memória, num processo só.
"""

import asyncio
import json
import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass

from starlette.websockets import WebSocket

from app.services.board_gate import Guest
from app.services.board_live import (
    CLOSE_INTERNAL,
    CLOSE_NOT_ALLOWED,
    CLOSE_POLICY,
    CLOSE_REPLACED,
    CLOSE_RESTART,
    CLOSE_TRY_LATER,
    MAX_CONNECTIONS_PER_USER,
    RECHECK_SECONDS,
    SEND_TIMEOUT_SECONDS,
)

log = logging.getLogger("kob.campaign_signals")

Readmit = Callable[[], Awaitable[Guest | None]]


@dataclass(eq=False)
class _Connection:
    campaign_id: int
    user_id: int
    websocket: WebSocket
    # Resolvido com o código de fechamento quando o centro decide encerrar a conexão.
    kicked: asyncio.Future[int]
    # Id da rolagem mais nova ainda não avisada a esta conexão.
    pending: int | None = None
    sending: bool = False

    def kick(self, code: int) -> None:
        if not self.kicked.done():
            self.kicked.set_result(code)


async def _close(websocket: WebSocket, code: int) -> None:
    """Fecha sem se importar se o outro lado já foi embora ou parou de ler."""
    try:
        async with asyncio.timeout(SEND_TIMEOUT_SECONDS):
            await websocket.close(code=code)
    except Exception as exc:
        log.debug("fechamento %d não entregue (%s)", code, type(exc).__name__)


async def _read(connection: _Connection) -> int | None:
    """Espera a conexão cair (None). Daqui não se recebe nada: qualquer mensagem encerra."""
    message = await connection.websocket.receive()
    return None if message["type"] == "websocket.disconnect" else CLOSE_POLICY


async def _recheck(readmit: Readmit) -> int:
    """Confere de tempos em tempos se a pessoa ainda pode estar aqui; devolve o código quando não pode."""
    while True:
        await asyncio.sleep(RECHECK_SECONDS)
        try:
            guest = await readmit()
        except Exception as exc:
            # Sem resposta do banco não dá para manter; a tela tenta de novo e passa pela entrada.
            log.debug("revalidação falhou (%s)", type(exc).__name__)
            return CLOSE_INTERNAL
        if guest is None:
            return CLOSE_NOT_ALLOWED


class CampaignSignals:
    """As mesas com alguém à escuta. Uma instância por aplicação, em `app.state.campaign_signals`."""

    def __init__(self) -> None:
        # Em cada mesa, por ordem de chegada.
        self._rooms: dict[int, list[_Connection]] = {}
        # Referência forte aos envios em curso: o asyncio só guarda uma fraca.
        self._tasks: set[asyncio.Task[None]] = set()

    def announce_roll(self, campaign_id: int, roll_id: int) -> None:
        """Agenda o aviso para quem está à escuta na mesa. Não espera rede."""
        for connection in self._rooms.get(campaign_id, ()):
            connection.pending = max(connection.pending or 0, roll_id)
            # Com envio em andamento, ele mesmo leva o que ficou pendente.
            if not connection.sending:
                connection.sending = True
                task = asyncio.create_task(self._send(connection))
                self._tasks.add(task)
                task.add_done_callback(self._tasks.discard)

    async def serve(self, websocket: WebSocket, campaign_id: int, guest: Guest, readmit: Readmit) -> None:
        """Atende uma conexão já aceita até ela acabar. `readmit` confere de novo se a pessoa pode ficar."""
        connection = self._join(websocket, campaign_id, guest)
        helpers: list[asyncio.Task[int | None]] = []
        try:
            reader = asyncio.create_task(_read(connection))
            helpers.append(reader)
            keeper = asyncio.create_task(_recheck(readmit))
            helpers.append(keeper)
            await asyncio.wait({reader, keeper, connection.kicked}, return_when=asyncio.FIRST_COMPLETED)
            if connection.kicked.done():
                code: int | None = connection.kicked.result()
            elif reader.done():
                code = reader.result()
            else:
                code = keeper.result()
        finally:
            # Primeiro sai da mesa, sem espera no meio: um cancelamento aqui não deixa ninguém para trás.
            self._remove(connection)
            for helper in helpers:
                helper.cancel()
            await asyncio.gather(*helpers, return_exceptions=True)
        if code is not None:
            await _close(websocket, code)

    async def aclose(self) -> None:
        """Encerra conexões e envios no desligamento da aplicação."""
        for connections in self._rooms.values():
            for connection in connections:
                connection.kick(CLOSE_RESTART)
        self._rooms.clear()
        tasks = list(self._tasks)
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

    def _join(self, websocket: WebSocket, campaign_id: int, guest: Guest) -> _Connection:
        own = [other for other in self._rooms.get(campaign_id, ()) if other.user_id == guest.user_id]
        for oldest in own[: max(0, len(own) - MAX_CONNECTIONS_PER_USER + 1)]:
            self._remove(oldest)
            oldest.kick(CLOSE_REPLACED)
        connection = _Connection(
            campaign_id=campaign_id,
            user_id=guest.user_id,
            websocket=websocket,
            kicked=asyncio.get_running_loop().create_future(),
        )
        self._rooms.setdefault(campaign_id, []).append(connection)
        return connection

    def _remove(self, connection: _Connection) -> None:
        """Tira a conexão da mesa; mesa vazia some. Pode ser chamada mais de uma vez."""
        connections = self._rooms.get(connection.campaign_id, [])
        if connection not in connections:
            return
        connections.remove(connection)
        if not connections:
            del self._rooms[connection.campaign_id]

    async def _send(self, connection: _Connection) -> None:
        """Leva o aviso a uma conexão. Falha ou demora tira só ela da mesa."""
        try:
            while (roll_id := connection.pending) is not None:
                connection.pending = None
                async with asyncio.timeout(SEND_TIMEOUT_SECONDS):
                    await connection.websocket.send_text(json.dumps({"rolls": roll_id}))
        except Exception as exc:
            log.debug("conexão removida: envio falhou (%s)", type(exc).__name__)
            self._remove(connection)
            connection.kick(CLOSE_TRY_LATER)
        finally:
            connection.sending = False
