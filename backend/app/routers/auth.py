"""Rotas de autenticação: cadastro, login, logout e usuário atual."""

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.errors import ApiError
from app.core.security import SESSION_COOKIE
from app.db.engine import get_db
from app.db.models import User
from app.schemas.auth import Credentials, PasswordChange, RegisterBody, RegistrationInfo, UserOut
from app.services import access
from app.services import auth as auth_service

router = APIRouter(prefix="/auth", tags=["auth"])


def _settings(request: Request) -> Settings:
    return request.app.state.settings


def _set_session_cookie(response: Response, settings: Settings, token: str) -> None:
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=settings.session_days * 86400,
        path="/",
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
    )


async def _out(request: Request, db: AsyncSession, user: User) -> UserOut:
    admin = auth_service.is_admin(_settings(request), user)
    return auth_service.user_out(user, admin)


@router.post("/register", status_code=status.HTTP_201_CREATED, response_model=UserOut)
async def register(
    body: RegisterBody,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> UserOut:
    settings = _settings(request)
    client_key = request.client.host if request.client else "-"
    user = await auth_service.register_user(
        db,
        settings,
        body.username,
        body.password,
        body.invite_code,
        request.app.state.invite_limiter,
        client_key,
    )
    token = await auth_service.create_session(db, settings, user)
    await db.commit()
    _set_session_cookie(response, settings, token)
    return await _out(request, db, user)


@router.post("/login", response_model=UserOut)
async def login(
    body: Credentials,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> UserOut:
    settings = _settings(request)
    user = await auth_service.authenticate(db, request.app.state.login_limiter, body.username, body.password)
    token = await auth_service.create_session(db, settings, user)
    await db.commit()
    _set_session_cookie(response, settings, token)
    return await _out(request, db, user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(request: Request, db: AsyncSession = Depends(get_db)) -> Response:
    settings = _settings(request)
    await auth_service.delete_session(db, request.cookies.get(SESSION_COOKIE))
    await db.commit()
    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    response.delete_cookie(
        SESSION_COOKIE,
        path="/",
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
    )
    return response


@router.get("/me", response_model=UserOut)
async def me(
    request: Request,
    user: User = Depends(auth_service.get_session_user),
    db: AsyncSession = Depends(get_db),
) -> UserOut:
    return await _out(request, db, user)


@router.post("/password", response_model=UserOut)
async def change_password(
    body: PasswordChange,
    request: Request,
    user: User = Depends(auth_service.get_session_user),
    db: AsyncSession = Depends(get_db),
) -> UserOut:
    if auth_service.is_admin(_settings(request), user):
        raise ApiError(
            400,
            "password_managed_by_config",
            "A senha desta conta é definida na configuração do servidor.",
        )
    await auth_service.change_password(
        db,
        request.app.state.login_limiter,
        user,
        request.cookies.get(SESSION_COOKIE),
        body.current_password,
        body.new_password,
    )
    await db.commit()
    return await _out(request, db, user)


@router.get("/registration", response_model=RegistrationInfo)
async def registration_info(
    request: Request, response: Response, db: AsyncSession = Depends(get_db)
) -> RegistrationInfo:
    settings = _settings(request)
    response.headers["Cache-Control"] = "no-store"
    mode = await access.get_mode(db, settings)
    return RegistrationInfo(
        enabled=settings.registration_enabled,
        invite_required=settings.registration_enabled and mode == "invite",
    )
