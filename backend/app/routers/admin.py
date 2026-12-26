"""Painel do administrador: lista de contas e redefinição de senha."""

import asyncio
import logging

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import iso_utc
from app.core.errors import ApiError
from app.core.security import hash_password
from app.db.engine import get_db
from app.core.clock import utcnow
from app.db.models import BugReport, Campaign, CampaignMember, CampaignRoll, Session, Sheet, User
from app.schemas.bug import BugReportOut, BugReportPatch
from app.schemas.admin import (
    AdminPasswordReset,
    AdminUserOut,
    RegistrationAdminOut,
    RegistrationPatch,
)
from app.services import access
from app.services import auth as auth_service
from app.services import campaigns as campaigns_service
from app.services import portraits
from app.services import sheets as sheets_service

router = APIRouter(prefix="/admin", tags=["admin"])
log = logging.getLogger("kob.admin")


@router.get("/users", response_model=list[AdminUserOut])
async def list_users(
    request: Request,
    admin: User = Depends(auth_service.require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[AdminUserOut]:
    settings = request.app.state.settings
    counts = dict(
        (await db.execute(select(Sheet.owner_id, func.count()).group_by(Sheet.owner_id))).all()
    )
    gm_counts = dict(
        (
            await db.execute(select(Campaign.owner_id, func.count()).group_by(Campaign.owner_id))
        ).all()
    )
    users = (await db.scalars(select(User).order_by(User.username_key, User.id))).all()
    return [
        AdminUserOut(
            id=u.id,
            username=u.username,
            created_at=iso_utc(u.created_at),
            is_admin=auth_service.is_admin(settings, u),
            must_change_password=u.must_change_password,
            sheet_count=counts.get(u.id, 0),
            campaign_count=gm_counts.get(u.id, 0),
        )
        for u in users
    ]


@router.post("/users/{user_id}/reset-password", response_model=AdminPasswordReset)
async def reset_password(
    user_id: int,
    request: Request,
    response: Response,
    admin: User = Depends(auth_service.require_admin),
    db: AsyncSession = Depends(get_db),
) -> AdminPasswordReset:
    target = await db.get(User, user_id)
    if target is None:
        raise ApiError(404, "user_not_found", "Conta não encontrada.")
    if target.id == admin.id:
        raise ApiError(
            400, "cannot_reset_self", "Para trocar a sua própria senha, use a tela de troca de senha."
        )
    temporary = auth_service.new_temporary_password()
    target.password_hash = await asyncio.to_thread(hash_password, temporary)
    target.must_change_password = True
    await db.execute(delete(Session).where(Session.user_id == target.id))
    await db.commit()
    request.app.state.login_limiter.reset(target.username_key)
    log.info("administrador %s redefiniu a senha de %s", admin.username, target.username)
    response.headers["Cache-Control"] = "no-store"
    return AdminPasswordReset(user_id=target.id, username=target.username, temporary_password=temporary)


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(
    user_id: int,
    request: Request,
    admin: User = Depends(auth_service.require_admin),
    db: AsyncSession = Depends(get_db),
) -> Response:
    target = await db.get(User, user_id)
    if target is None:
        raise ApiError(404, "user_not_found", "Conta não encontrada.")
    if target.id == admin.id:
        raise ApiError(400, "cannot_delete_self", "A conta do administrador não pode ser excluída.")
    username, key = target.username, target.username_key

    # 1. Mesas que a conta mestra: apagadas como em "apagar a mesa" (fichas dos outros só desvinculam).
    owned = list(await db.scalars(select(Campaign).where(Campaign.owner_id == target.id)))
    npc_files: list[str] = []
    image_files: list[str] = []
    board_files: list[str] = []
    for campaign in owned:
        portraits_of_npcs, images_of_scene, photos_of_board = await campaigns_service.delete_campaign(
            db, campaign
        )
        npc_files += portraits_of_npcs
        image_files += images_of_scene
        board_files += photos_of_board

    # 2. Mesas em que a conta joga: fichas desvinculadas (limpa relações dos outros), participação
    #    apagada e mesa tocada.
    joined = list(
        await db.scalars(select(CampaignMember.campaign_id).where(CampaignMember.user_id == target.id))
    )
    for campaign_id in joined:
        mine = list(
            await db.scalars(
                select(Sheet.id).where(Sheet.owner_id == target.id, Sheet.campaign_id == campaign_id)
            )
        )
        await sheets_service.detach_sheets(db, campaign_id, mine)
        await db.execute(
            delete(CampaignMember).where(
                CampaignMember.campaign_id == campaign_id, CampaignMember.user_id == target.id
            )
        )
        await db.execute(
            update(Campaign).where(Campaign.id == campaign_id).values(updated_at=utcnow())
        )

    # 3. Fichas, sessões e a conta.
    portraits_to_remove = list(
        await db.scalars(
            select(Sheet.portrait_file).where(Sheet.owner_id == target.id, Sheet.portrait_file.is_not(None))
        )
    )
    sheet_count = await db.scalar(select(func.count()).select_from(Sheet).where(Sheet.owner_id == target.id))
    await db.execute(delete(Sheet).where(Sheet.owner_id == target.id))
    # Rolagens nas mesas dos outros ficam, sem o vínculo com a conta (o FK também faz isso).
    await db.execute(
        update(CampaignRoll).where(CampaignRoll.user_id == target.id).values(user_id=None)
    )
    await db.execute(delete(Session).where(Session.user_id == target.id))
    await db.execute(delete(User).where(User.id == target.id))
    await db.commit()

    media_dir = request.app.state.settings.media_dir
    for portrait_file in portraits_to_remove + npc_files:
        portraits.remove_portrait_file(media_dir, portrait_file)
    for image_file in image_files:
        portraits.remove_scene_image_file(media_dir, image_file)
    for board_file in board_files:
        portraits.remove_board_image_file(media_dir, board_file)
    request.app.state.login_limiter.reset(key)
    log.info(
        "administrador %s excluiu a conta %s (%d fichas, %d mesas)",
        admin.username,
        username,
        sheet_count or 0,
        len(owned),
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


async def _registration_out(request: Request, response: Response, db: AsyncSession) -> RegistrationAdminOut:
    settings = request.app.state.settings
    response.headers["Cache-Control"] = "no-store"
    mode = await access.get_mode(db, settings)
    code = await access.get_code(db)
    await db.commit()
    return RegistrationAdminOut(mode=mode, invite_code=code, env_enabled=settings.registration_enabled)


@router.get("/registration", response_model=RegistrationAdminOut)
async def get_registration(
    request: Request,
    response: Response,
    admin: User = Depends(auth_service.require_admin),
    db: AsyncSession = Depends(get_db),
) -> RegistrationAdminOut:
    return await _registration_out(request, response, db)


@router.patch("/registration", response_model=RegistrationAdminOut)
async def patch_registration(
    body: RegistrationPatch,
    request: Request,
    response: Response,
    admin: User = Depends(auth_service.require_admin),
    db: AsyncSession = Depends(get_db),
) -> RegistrationAdminOut:
    await access.set_mode(db, body.mode)
    log.info("administrador %s %s o cadastro", admin.username, "abriu" if body.mode == "open" else "fechou")
    return await _registration_out(request, response, db)


@router.post("/registration/rotate-code", response_model=RegistrationAdminOut)
async def rotate_registration_code(
    request: Request,
    response: Response,
    admin: User = Depends(auth_service.require_admin),
    db: AsyncSession = Depends(get_db),
) -> RegistrationAdminOut:
    await access.rotate_code(db)
    log.info("administrador %s gerou novo código de convite", admin.username)
    return await _registration_out(request, response, db)


# --- relatos de bug -----------------------------------------------


def _bug_out(report: BugReport) -> BugReportOut:
    return BugReportOut(
        id=report.id,
        username=report.username,
        message=report.message,
        page=report.page,
        screen=report.screen,
        user_agent=report.user_agent,
        created_at=iso_utc(report.created_at),
        resolved_at=iso_utc(report.resolved_at) if report.resolved_at else None,
    )


def _bug_not_found() -> ApiError:
    return ApiError(404, "bug_report_not_found", "Relato não encontrado.")


@router.get("/bug-reports", response_model=list[BugReportOut])
async def list_bug_reports(
    response: Response,
    admin: User = Depends(auth_service.require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[BugReportOut]:
    response.headers["Cache-Control"] = "no-store"
    rows = await db.scalars(
        select(BugReport).order_by(BugReport.created_at.desc(), BugReport.id.desc()).limit(200)
    )
    return [_bug_out(r) for r in rows]


@router.patch("/bug-reports/{report_id}", response_model=BugReportOut)
async def patch_bug_report(
    report_id: int,
    body: BugReportPatch,
    response: Response,
    admin: User = Depends(auth_service.require_admin),
    db: AsyncSession = Depends(get_db),
) -> BugReportOut:
    response.headers["Cache-Control"] = "no-store"
    report = await db.get(BugReport, report_id)
    if report is None:
        raise _bug_not_found()
    report.resolved_at = utcnow() if body.resolved else None
    await db.commit()
    return _bug_out(report)


@router.delete("/bug-reports/{report_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_bug_report(
    report_id: int,
    admin: User = Depends(auth_service.require_admin),
    db: AsyncSession = Depends(get_db),
) -> Response:
    report = await db.get(BugReport, report_id)
    if report is None:
        raise _bug_not_found()
    await db.delete(report)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
