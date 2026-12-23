"""Erros da API no formato {"detail": {"code", "message", ...}}."""

import math
from typing import Any

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException


class ApiError(StarletteHTTPException):
    """Erro com código estável para o cliente; campos extras vão junto no `detail`."""

    def __init__(self, status_code: int, code: str, message: str, **extra: Any) -> None:
        super().__init__(status_code=status_code, detail={"code": code, "message": message, **extra})


_DEFAULT_CODES: dict[int, tuple[str, str]] = {
    400: ("bad_request", "Requisição inválida."),
    401: ("not_authenticated", "Sessão ausente ou expirada."),
    403: ("forbidden", "Acesso negado."),
    404: ("not_found", "Rota não encontrada."),
    405: ("method_not_allowed", "Método não permitido nesta rota."),
    413: ("payload_too_large", "Corpo da requisição grande demais."),
    415: ("unsupported_media_type", "Tipo de conteúdo não suportado."),
}


def _http_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, StarletteHTTPException)
    detail = exc.detail
    if not (isinstance(detail, dict) and "code" in detail):
        code, message = _DEFAULT_CODES.get(exc.status_code, ("http_error", "Erro na requisição."))
        detail = {"code": code, "message": message}
    return JSONResponse({"detail": detail}, status_code=exc.status_code, headers=exc.headers)


def _unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(
        {"detail": {"code": "internal_error", "message": "Erro interno do servidor."}},
        status_code=500,
    )


def _json_safe(value: Any) -> Any:
    """NaN e infinito viram texto: o JSON da resposta não os aceita e o 422 sairia como 500."""
    if isinstance(value, float) and not math.isfinite(value):
        return str(value)
    if isinstance(value, dict):
        return {key: _json_safe(item) for key, item in value.items()}
    if isinstance(value, list):
        return [_json_safe(item) for item in value]
    return value


def _validation_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """422 no formato padrão do FastAPI, sem devolver o que foi digitado nas rotas de login.

    O Pydantic põe o valor recusado em `input` (a senha curta, ou o corpo inteiro quando
    falta um campo). Nas rotas de autenticação esse campo é removido.
    """
    assert isinstance(exc, RequestValidationError)
    errors = _json_safe(jsonable_encoder(exc.errors()))
    if request.url.path.startswith("/api/auth/"):
        for error in errors:
            error.pop("input", None)
    return JSONResponse({"detail": errors}, status_code=422)


def install_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(RequestValidationError, _validation_exception_handler)
    app.add_exception_handler(StarletteHTTPException, _http_exception_handler)
    app.add_exception_handler(Exception, _unhandled_exception_handler)
