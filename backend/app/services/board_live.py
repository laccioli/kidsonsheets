"""Centro da conexão ao vivo do quadro: ponteiros, peças em que cada um mexe e aviso de revisão nova.

Tudo em memória, num processo só, e nada é gravado. Quem pode entrar e com que nome é decidido
em `board_gate`; aqui não se lê cookie nem banco.

Cada conexão guarda as novidades que ainda não recebeu. Uma tarefa por mesa dorme até haver
novidade e, enquanto houver, entrega no máximo `TICKS_PER_SECOND` lotes por segundo. O envio de
cada lote corre à parte: quem está lento acumula as próprias novidades sem atrasar os outros.
"""

import asyncio
import json
import logging
import math
from collections.abc import Awaitable, Callable, Coroutine
from dataclasses import dataclass, field
from itertools import count
from typing import Any

from starlette.websockets import WebSocket

from app.services.board_gate import Guest

log = logging.getLogger("kob.board_live")

TICKS_PER_SECOND = 12
RECHECK_SECONDS = 60.0
SEND_TIMEOUT_SECONDS = 5.0
MAX_CONNECTIONS_PER_USER = 3
MAX_CONNECTIONS_PER_ROOM = 24
MAX_MESSAGE_CHARS = 1024
# A tela manda no máximo 12 por segundo; a folga cobre a rajada de uma rede que destravou.
MAX_MESSAGES_PER_SECOND = 100
MAX_COORDINATE = 20_000
MAX_SELECTED = 60
# Maior inteiro que a tela representa sem perder precisão.
MAX_ITEM_ID = 2**53 - 1
COLORS = 8

CLOSE_POLICY = 1008
CLOSE_TOO_BIG = 1009
CLOSE_INTERNAL = 1011
CLOSE_RESTART = 1012
CLOSE_TRY_LATER = 1013
CLOSE_NOT_ALLOWED = 4401
CLOSE_REPLACED = 4408

# Posição no quadro; None quando o ponteiro está fora dele.
Point = tuple[float, float] | None


@dataclass(frozen=True)
class Selection:
    """Peças em que a pessoa está mexendo. Os ids não são conferidos: quem recebe ignora os que não conhece."""

    items: tuple[int, ...] = ()
    write: bool = False


@dataclass(eq=False)
class _Connection:
    """Uma aba conectada e o que ela ainda não recebeu."""

    id: int
    user_id: int
    name: str
    color: int
    websocket: WebSocket
    room: "_Room"
    # Resolvido com o código de fechamento quando o centro decide encerrar a conexão.
    kicked: asyncio.Future[int]
    point: Point = None
    selection: Selection = Selection()
    # Há um envio em andamento. Começa ligado: nada sai antes do `hello`.
    busy: bool = True
    joined: "set[_Connection]" = field(default_factory=set)
    moved: "set[_Connection]" = field(default_factory=set)
    selected: "set[_Connection]" = field(default_factory=set)
    left: set[int] = field(default_factory=set)
    rev: int | None = None

    def peer(self) -> dict[str, Any]:
        x, y = self.point or (None, None)
        return {
            "id": self.id,
            "name": self.name,
            "color": self.color,
            "x": x,
            "y": y,
            "sel": self.selection.items,
            "write": self.selection.write,
        }

    def kick(self, code: int) -> None:
        if not self.kicked.done():
            self.kicked.set_result(code)

    def has_news(self) -> bool:
        return bool(self.joined or self.moved or self.selected or self.left or self.rev is not None)

    def take_news(self) -> list[str]:
        """As mensagens com tudo o que está pendente, que deixa de estar."""
        tick: dict[str, Any] = {}
        if self.joined:
            tick["join"] = [other.peer() for other in _by_id(self.joined)]
        # Quem acabou de entrar já vai com a posição e as peças no `join`.
        moved = _by_id(self.moved - self.joined)
        if move := [[other.id, *other.point] for other in moved if other.point is not None]:
            tick["move"] = move
        if hide := [other.id for other in moved if other.point is None]:
            tick["hide"] = hide
        if selected := _by_id(self.selected - self.joined):
            tick["sel"] = [[other.id, other.selection.items, other.selection.write] for other in selected]
        if self.left:
            tick["left"] = sorted(self.left)
        messages = [_dump({"tick": tick})] if tick else []
        if self.rev is not None:
            messages.append(_dump({"rev": self.rev}))
        self.joined.clear()
        self.moved.clear()
        self.selected.clear()
        self.left.clear()
        self.rev = None
        return messages


@dataclass(eq=False)
class _Room:
    campaign_id: int
    connections: dict[int, _Connection] = field(default_factory=dict)
    wake: asyncio.Event = field(default_factory=asyncio.Event)
    task: asyncio.Task[None] | None = None


def _by_id(connections: set[_Connection]) -> list[_Connection]:
    return sorted(connections, key=lambda connection: connection.id)


def _dump(message: dict[str, Any]) -> str:
    return json.dumps(message, separators=(",", ":"))


def _refuse_constant(name: str) -> None:
    raise ValueError(f"valor não aceito: {name}")


def _coordinate(value: object) -> float:
    # `type`, e não `isinstance`: `bool` é subclasse de `int`.
    # Só o `float` pode não ser finito, e `isfinite` estoura com um `int` de centenas de dígitos.
    if type(value) is not int and not (type(value) is float and math.isfinite(value)):
        raise ValueError("coordenada inválida")
    return max(-MAX_COORDINATE, min(MAX_COORDINATE, value))  # type: ignore[type-var, return-value]


def _selection(items: object, write: object) -> Selection:
    if type(write) is not bool or not isinstance(items, list) or len(items) > MAX_SELECTED:
        raise ValueError("seleção inválida")
    if any(type(item) is not int or not 1 <= item <= MAX_ITEM_ID for item in items):
        raise ValueError("peça inválida")
    if len(set(items)) != len(items) or (write and len(items) != 1):
        raise ValueError("seleção inválida")
    return Selection(tuple(items), write)


def parse_message(text: str) -> Point | Selection:
    """Lê `{"x", "y"}`, `{"hide": true}` ou `{"sel": [...]}` com `write` opcional; o resto é ValueError."""
    try:
        data = json.loads(text, parse_constant=_refuse_constant)
    except RecursionError:
        raise ValueError("mensagem inválida") from None
    if isinstance(data, dict):
        if data.keys() == {"x", "y"}:
            return _coordinate(data["x"]), _coordinate(data["y"])
        if data.keys() == {"hide"} and data["hide"] is True:
            return None
        if data.keys() == {"sel"}:
            return _selection(data["sel"], False)
        if data.keys() == {"sel", "write"}:
            return _selection(data["sel"], data["write"])
    raise ValueError("mensagem inválida")


async def _close(websocket: WebSocket, code: int) -> None:
    """Fecha sem se importar se o outro lado já foi embora ou parou de ler."""
    try:
        async with asyncio.timeout(SEND_TIMEOUT_SECONDS):
            await websocket.close(code=code)
    except Exception as exc:
        log.debug("fechamento %d não entregue (%s)", code, type(exc).__name__)


class BoardLive:
    """As mesas com alguém conectado. Uma instância por aplicação, em `app.state.board_live`."""

    def __init__(self) -> None:
        self._rooms: dict[int, _Room] = {}
        self._ids = count(1)
        # Referência forte às tarefas em curso: o asyncio só guarda uma fraca.
        self._tasks: set[asyncio.Task[None]] = set()

    # --- uso pelas rotas ---------------------------------------------------------------------

    def announce(self, campaign_id: int, rev: int) -> None:
        """Marca a revisão nova para quem está na mesa. Não espera rede: quem envia é a tarefa da mesa."""
        room = self._rooms.get(campaign_id)
        if room is None:
            return
        for connection in room.connections.values():
            connection.rev = max(connection.rev or 0, rev)
        room.wake.set()

    async def serve(
        self,
        websocket: WebSocket,
        campaign_id: int,
        guest: Guest,
        readmit: Callable[[], Awaitable[Guest | None]],
    ) -> None:
        """Atende uma conexão já aceita até ela acabar. `readmit` confere de novo se a pessoa pode ficar."""
        connection = self._join(websocket, campaign_id, guest)
        if connection is None:
            await _close(websocket, CLOSE_POLICY)
            return
        helpers: list[asyncio.Task[int | None]] = []
        try:
            # Sem espera entre a entrada e a lista: as duas são do mesmo instante.
            others = [other for other in connection.room.connections.values() if other is not connection]
            hello = {"id": connection.id, "peers": [other.peer() for other in others]}
            await self._deliver(connection, [_dump({"hello": hello})])

            reader = asyncio.create_task(self._read(connection))
            helpers.append(reader)
            keeper = asyncio.create_task(self._recheck(connection, readmit))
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
        """Encerra as tarefas das mesas no desligamento da aplicação."""
        for room in self._rooms.values():
            for connection in room.connections.values():
                connection.kick(CLOSE_RESTART)
        self._rooms.clear()
        tasks = list(self._tasks)
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

    # --- entrada e saída ---------------------------------------------------------------------

    def _join(self, websocket: WebSocket, campaign_id: int, guest: Guest) -> _Connection | None:
        """Põe a conexão na mesa e avisa os outros; None se a mesa está cheia."""
        room = self._rooms.get(campaign_id)
        if room is not None:
            # Em ordem de chegada: o dicionário guarda a ordem de inserção.
            own = [other for other in room.connections.values() if other.user_id == guest.user_id]
            for oldest in own[: max(0, len(own) - MAX_CONNECTIONS_PER_USER + 1)]:
                self._remove(oldest)
                oldest.kick(CLOSE_REPLACED)
            if len(room.connections) >= MAX_CONNECTIONS_PER_ROOM:
                return None
        # Lida de novo: a mesa some do dicionário se a saída acima a esvaziou.
        room = self._rooms.get(campaign_id)
        if room is None:
            room = self._rooms[campaign_id] = _Room(campaign_id)
            room.task = self._spawn(self._run(room))
        connection = _Connection(
            id=next(self._ids),
            user_id=guest.user_id,
            name=guest.name,
            color=self._pick_color(room, guest.user_id),
            websocket=websocket,
            room=room,
            kicked=asyncio.get_running_loop().create_future(),
        )
        room.connections[connection.id] = connection
        self._tell_joined(connection)
        return connection

    @staticmethod
    def _pick_color(room: _Room, user_id: int) -> int:
        taken: set[int] = set()
        for other in room.connections.values():
            if other.user_id == user_id:
                return other.color
            taken.add(other.color)
        preferred = user_id % COLORS
        if preferred not in taken:
            return preferred
        return next((color for color in range(COLORS) if color not in taken), preferred)

    def _remove(self, connection: _Connection) -> None:
        """Tira a conexão da mesa e avisa os outros. Pode ser chamada mais de uma vez."""
        room = connection.room
        if room.connections.pop(connection.id, None) is None:
            return
        for other in room.connections.values():
            other.joined.discard(connection)
            other.moved.discard(connection)
            other.selected.discard(connection)
            other.left.add(connection.id)
        if room.connections:
            room.wake.set()
            return
        if self._rooms.get(room.campaign_id) is room:
            del self._rooms[room.campaign_id]
        if room.task is not None:
            room.task.cancel()

    # --- novidades ---------------------------------------------------------------------------

    def _tell_joined(self, connection: _Connection) -> None:
        """Os outros recebem os dados completos da conexão: ela entrou ou mudou de nome."""
        for other in connection.room.connections.values():
            if other is not connection:
                other.joined.add(connection)
        connection.room.wake.set()

    def _place(self, connection: _Connection, point: Point) -> None:
        room = connection.room
        # Quem já saiu da mesa pode ter mensagem na fila de leitura.
        if connection.id not in room.connections or connection.point == point:
            return
        connection.point = point
        for other in room.connections.values():
            if other is not connection:
                other.moved.add(connection)
        room.wake.set()

    def _select(self, connection: _Connection, selection: Selection) -> None:
        room = connection.room
        if connection.id not in room.connections or connection.selection == selection:
            return
        connection.selection = selection
        for other in room.connections.values():
            if other is not connection:
                other.selected.add(connection)
        room.wake.set()

    # --- envio -------------------------------------------------------------------------------

    def _spawn(self, work: Coroutine[Any, Any, None]) -> asyncio.Task[None]:
        task = asyncio.create_task(work)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)
        return task

    async def _run(self, room: _Room) -> None:
        """Tarefa da mesa: dorme sem novidade e, com novidade, entrega um lote por batida."""
        while True:
            await room.wake.wait()
            room.wake.clear()
            for connection in list(room.connections.values()):
                # Com envio em andamento a novidade fica guardada; o fim do envio acorda a mesa.
                if connection.busy or not connection.has_news():
                    continue
                connection.busy = True
                self._spawn(self._deliver(connection, connection.take_news()))
            await asyncio.sleep(1 / TICKS_PER_SECOND)

    async def _deliver(self, connection: _Connection, messages: list[str]) -> None:
        """Envia a uma conexão. Falha ou demora tira só ela da mesa."""
        try:
            async with asyncio.timeout(SEND_TIMEOUT_SECONDS):
                for message in messages:
                    await connection.websocket.send_text(message)
        except Exception as exc:
            log.debug("conexão %d removida: envio falhou (%s)", connection.id, type(exc).__name__)
            self._remove(connection)
            connection.kick(CLOSE_TRY_LATER)
            return
        connection.busy = False
        if connection.has_news():
            connection.room.wake.set()

    # --- leitura e revalidação ---------------------------------------------------------------

    async def _read(self, connection: _Connection) -> int | None:
        """Lê até a conexão cair (None) ou quebrar uma regra (código de fechamento)."""
        clock = asyncio.get_running_loop().time
        window_start = clock()
        received = 0
        while True:
            message = await connection.websocket.receive()
            if message["type"] == "websocket.disconnect":
                return None
            now = clock()
            if now - window_start >= 1:
                window_start = now
                received = 0
            received += 1
            if received > MAX_MESSAGES_PER_SECOND:
                return CLOSE_POLICY
            text = message.get("text")
            if text is None:
                return CLOSE_POLICY
            if len(text) > MAX_MESSAGE_CHARS:
                return CLOSE_TOO_BIG
            try:
                parsed = parse_message(text)
            except ValueError:
                return CLOSE_POLICY
            if isinstance(parsed, Selection):
                self._select(connection, parsed)
            else:
                self._place(connection, parsed)

    async def _recheck(
        self, connection: _Connection, readmit: Callable[[], Awaitable[Guest | None]]
    ) -> int:
        """Confere de tempos em tempos se a pessoa ainda pode estar aqui; devolve o código quando não pode."""
        while True:
            await asyncio.sleep(RECHECK_SECONDS)
            try:
                guest = await readmit()
            except Exception as exc:
                # Sem resposta do banco não dá para manter; a tela tenta de novo e passa pela entrada.
                log.debug("conexão %d: revalidação falhou (%s)", connection.id, type(exc).__name__)
                return CLOSE_INTERNAL
            if guest is None:
                return CLOSE_NOT_ALLOWED
            if guest.name != connection.name and connection.id in connection.room.connections:
                connection.name = guest.name
                self._tell_joined(connection)
