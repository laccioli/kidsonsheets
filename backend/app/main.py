"""Aplicação FastAPI: API em /api e build estático do frontend na raiz."""

import re
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse
from starlette.datastructures import Headers, MutableHeaders
from starlette.routing import Match
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app import __version__
from app.core.config import Settings, get_settings
from app.core.errors import ApiError, install_error_handlers
from app.core.security import LoginRateLimiter
from app.db.engine import build_engine, build_sessionmaker, migrate_to_head, prepare_directories
from app.routers import admin, auth, board, bugs, campaigns, health, presets, sheets
from app.services.access import ensure_invite_code
from app.services.auth import ensure_admin_account
from app.services.board_live import BoardLive
from app.services.campaign_signals import CampaignSignals
from app.services.presets import load_presets

CONTENT_SECURITY_POLICY = (
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; "
    "font-src 'self' data:; frame-ancestors 'none'"
)
# Endereço que pode ir para a política: nome ou IP, com porta opcional, e mais nada.
_HOST = re.compile(r"[A-Za-z0-9.-]{1,253}(:\d{1,5})?")


def _content_security_policy(scope: Scope) -> str:
    """A política da página, com a conexão ao vivo liberada só para o próprio endereço."""
    host = Headers(scope=scope).get("host", "")
    if not _HOST.fullmatch(host):
        return CONTENT_SECURITY_POLICY
    return f"{CONTENT_SECURITY_POLICY}; connect-src 'self' ws://{host} wss://{host}"


ALL_METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]


class SecurityHeadersMiddleware:
    """Cabeçalhos de segurança em toda resposta; CSP só nas respostas HTML.

    Com `hsts=True` (produção, cookie seguro) manda também Strict-Transport-Security: depois da primeira
    visita por https o navegador não volta a usar http neste endereço.
    """

    def __init__(self, app: ASGIApp, hsts: bool = False) -> None:
        self.app = app
        self.hsts = hsts

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["X-Content-Type-Options"] = "nosniff"
                headers["Referrer-Policy"] = "same-origin"
                headers["X-Frame-Options"] = "DENY"
                if self.hsts:
                    headers["Strict-Transport-Security"] = "max-age=31536000"
                if headers.get("content-type", "").lower().startswith("text/html"):
                    headers["Content-Security-Policy"] = _content_security_policy(scope)
            await send(message)

        await self.app(scope, receive, send_with_headers)


def _frontend_index(settings: Settings) -> Path | None:
    dist = settings.frontend_dist
    if dist is None:
        return None
    index = dist / "index.html"
    return index if index.is_file() else None


def _mount_frontend(app: FastAPI, dist: Path) -> None:
    root = dist.resolve()
    index = root / "index.html"
    assets = root / "assets"
    # O index muda a cada build e aponta para os arquivos novos: o navegador sempre confere.
    index_headers = {"Cache-Control": "no-cache"}

    @app.api_route("/{full_path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    async def spa(full_path: str) -> FileResponse:
        if full_path == "api" or full_path.startswith("api/"):
            raise ApiError(404, "not_found", "Rota não encontrada.")
        if full_path:
            candidate = (root / full_path).resolve()
            # Nada fora da pasta do build (sem `..`).
            if candidate.is_relative_to(root) and candidate.is_file():
                if candidate == index:
                    return FileResponse(index, media_type="text/html", headers=index_headers)
                # Em `assets/` o nome leva o hash do conteúdo: o arquivo nunca muda de conteúdo.
                if candidate.is_relative_to(assets):
                    cache = "public, max-age=31536000, immutable"
                else:
                    cache = "public, max-age=3600"
                return FileResponse(candidate, headers={"Cache-Control": cache})
            # Arquivo de build que não existe mais não pode virar a página inicial.
            if full_path == "assets" or full_path.startswith("assets/"):
                raise ApiError(404, "not_found", "Arquivo não encontrado.")
        return FileResponse(index, media_type="text/html", headers=index_headers)


def create_app(settings: Settings | None = None) -> FastAPI:
    """Monta uma aplicação independente. Não toca no banco: isso acontece no lifespan."""
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        prepare_directories(settings.database_url, settings.media_dir)
        engine = build_engine(settings.database_url)
        try:
            await migrate_to_head(engine)
            app.state.engine = engine
            app.state.sessionmaker = build_sessionmaker(engine)
            await ensure_admin_account(app.state.sessionmaker, settings)
            await ensure_invite_code(app.state.sessionmaker)
            app.state.presets = load_presets()
            try:
                yield
            finally:
                await app.state.board_live.aclose()
                await app.state.campaign_signals.aclose()
        finally:
            # Fecha todas as conexões: no Windows, SQLite aberto impede apagar o arquivo.
            await engine.dispose()

    app = FastAPI(title="KoB Sheets", version=__version__, lifespan=lifespan)
    app.state.settings = settings
    app.state.invite_limiter = LoginRateLimiter(settings.invite_max_attempts, settings.invite_window_seconds)
    app.state.login_limiter = LoginRateLimiter(settings.login_max_attempts, settings.login_window_seconds)

    app.state.campaign_join_limiter = LoginRateLimiter(
        settings.campaign_join_max_attempts, settings.campaign_join_window_seconds
    )

    app.state.bug_limiter = LoginRateLimiter(10, 3600)  # 10 relatos por usuário por hora

    app.state.board_live = BoardLive()
    app.state.campaign_signals = CampaignSignals()

    install_error_handlers(app)
    app.add_middleware(SecurityHeadersMiddleware, hsts=settings.cookie_secure)

    for router in (
        health.router,
        auth.router,
        admin.router,
        sheets.router,
        campaigns.router,
        board.router,
        bugs.router,
        presets.router,
    ):
        app.include_router(router, prefix="/api")

    # Rotas registradas até aqui (a API e as de documentação), antes dos "pega-tudo".
    known_routes = list(app.router.routes)

    @app.api_route("/api/{rest:path}", methods=ALL_METHODS, include_in_schema=False)
    async def api_not_found(request: Request, rest: str) -> None:
        # Rota /api desconhecida: 404 em JSON, também quando o frontend está montado.
        # Caminho que existe com outro método continua 405.
        if any(route.matches(request.scope)[0] == Match.PARTIAL for route in known_routes):
            raise ApiError(405, "method_not_allowed", "Método não permitido nesta rota.")
        raise ApiError(404, "not_found", "Rota não encontrada.")

    index = _frontend_index(settings)
    if index is not None:
        _mount_frontend(app, index.parent)

    return app


app = create_app()
