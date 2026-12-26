"""Rotas de mesas. Quem não é membro recebe 404 em toda rota com `{id}`."""

from pathlib import Path

from fastapi import APIRouter, Depends, Query, Request, Response, WebSocket, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.datastructures import UploadFile

from app.core.errors import ApiError
from app.db.engine import get_db
from app.db.models import User
from app.schemas.campaign import (
    AtmosphereOut,
    AtmospherePatch,
    AtmosphereStateOut,
    CampaignCreate,
    CampaignOut,
    CampaignPatch,
    CampaignSummary,
    HookCreate,
    HookList,
    HookOut,
    HookPatch,
    ImageOut,
    InviteOut,
    JoinBody,
    MySheetBody,
    NpcCreate,
    NpcList,
    NpcOut,
    NpcPatch,
    RollCreate,
    RollList,
    RollOut,
    PlannedSceneCreate,
    PlannedSceneOut,
    PlannedScenePatch,
    SceneCardCreate,
    SceneCardOut,
    SceneCardPatch,
    SceneState,
    ThreatCreate,
    ThreatOut,
    ThreatPatch,
)
from app.schemas.sheet import SheetOut, SheetUpdate
from app.services import board_gate, portraits
from app.services import campaigns as svc
from app.services.auth import get_current_user
from app.services.board_live import CLOSE_NOT_ALLOWED, CLOSE_POLICY

router = APIRouter(prefix="/campaigns", tags=["campaigns"])


def _media_dir(request: Request) -> Path:
    return request.app.state.settings.media_dir


def _remove_images(request: Request, filenames: list[str]) -> None:
    for filename in filenames:
        portraits.remove_scene_image_file(_media_dir(request), filename)


@router.get("", response_model=list[CampaignSummary])
async def list_campaigns(
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> list[CampaignSummary]:
    return await svc.list_summaries(db, user)


@router.post("", status_code=status.HTTP_201_CREATED, response_model=CampaignOut)
async def create_campaign(
    body: CampaignCreate,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CampaignOut:
    campaign, member = await svc.create_campaign(db, request.app.state.settings, user, body)
    await db.commit()
    return await svc.build_out(db, campaign, member)


# Declarada antes de `/{campaign_id}`.
@router.post("/join", response_model=CampaignOut)
async def join_campaign(
    body: JoinBody,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CampaignOut:
    state = request.app.state
    campaign, member = await svc.join_campaign(
        db, state.settings, state.campaign_join_limiter, user, body.code
    )
    await db.commit()
    return await svc.build_out(db, campaign, member)


@router.get("/{campaign_id}", response_model=CampaignOut)
async def get_campaign(
    campaign_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> CampaignOut:
    campaign, member = await svc.get_campaign_and_member(db, user, campaign_id)
    return await svc.build_out(db, campaign, member)


@router.patch("/{campaign_id}", response_model=CampaignOut)
async def patch_campaign(
    campaign_id: int,
    body: CampaignPatch,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CampaignOut:
    campaign, member = await svc.get_campaign_and_member(db, user, campaign_id)
    if member.role != "gm":
        raise svc.gm_only()
    svc.patch_campaign(campaign, body)
    await db.commit()
    return await svc.build_out(db, campaign, member)


@router.delete("/{campaign_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_campaign(
    campaign_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    npc_files, image_files, board_files = await svc.delete_campaign(db, campaign)
    await db.commit()
    for filename in npc_files:
        portraits.remove_portrait_file(_media_dir(request), filename)
    _remove_images(request, image_files)
    for filename in board_files:
        portraits.remove_board_image_file(_media_dir(request), filename)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{campaign_id}/invite/rotate", response_model=InviteOut)
async def rotate_invite(
    campaign_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> InviteOut:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    code = await svc.rotate_invite(db, campaign)
    await db.commit()
    return InviteOut(invite_code=code)


@router.delete("/{campaign_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_member(
    campaign_id: int,
    user_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    campaign, me = await svc.get_campaign_and_member(db, user, campaign_id)
    await svc.remove_member(db, user, campaign, me, user_id)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put("/{campaign_id}/my-sheet", response_model=CampaignOut)
async def set_my_sheet(
    campaign_id: int,
    body: MySheetBody,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CampaignOut:
    campaign, member = await svc.get_campaign_and_member(db, user, campaign_id)
    await svc.set_my_sheet(db, user, campaign, body.sheet_id)
    await db.commit()
    return await svc.build_out(db, campaign, member)


@router.get("/{campaign_id}/sheets/{sheet_id}", response_model=SheetOut)
async def gm_read_sheet(
    campaign_id: int,
    sheet_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SheetOut:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    return await svc.gm_read_sheet(db, campaign, sheet_id)


@router.put("/{campaign_id}/sheets/{sheet_id}", response_model=SheetOut)
async def gm_update_sheet(
    campaign_id: int,
    sheet_id: str,
    body: SheetUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SheetOut:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    return await svc.gm_update_sheet(db, user, campaign, sheet_id, body.version, body.data)


@router.post("/{campaign_id}/rolls", status_code=status.HTTP_201_CREATED, response_model=RollOut)
async def add_roll(
    campaign_id: int,
    body: RollCreate,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> RollOut:
    campaign, member = await svc.get_campaign_and_member(db, user, campaign_id)
    roll = await svc.add_roll(db, user, campaign, member, body)
    await db.commit()
    request.app.state.campaign_signals.announce_roll(campaign_id, roll.id)
    return svc.roll_out(roll)


@router.get("/{campaign_id}/rolls", response_model=RollList)
async def list_rolls(
    campaign_id: int,
    after: int = Query(default=0, ge=0),
    limit: int = Query(default=30, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> RollList:
    # Qualquer membro da mesa lê as rolagens; quem não é da mesa recebe 404.
    campaign, _member = await svc.get_campaign_and_member(db, user, campaign_id)
    return await svc.list_rolls(db, campaign, after, limit)


# Sem `Depends` de banco ou de usuário: a dependência ficaria aberta pela vida inteira da conexão.
@router.websocket("/{campaign_id}/live")
async def campaign_live(websocket: WebSocket, campaign_id: int) -> None:
    """Avisos ao vivo para os membros da mesa: só o número da rolagem nova, nunca o conteúdo."""
    if not board_gate.same_origin(websocket):
        await websocket.close(code=CLOSE_POLICY)
        return
    sessionmaker = websocket.app.state.sessionmaker
    token = board_gate.session_token(websocket)

    async def admit() -> board_gate.Guest | None:
        return await board_gate.admit(sessionmaker, token, campaign_id)

    guest = await admit()
    # Aceita também quem vai ser recusado: antes disso a tela não consegue ler o código.
    await websocket.accept()
    if guest is None:
        await websocket.close(code=CLOSE_NOT_ALLOWED)
        return
    await websocket.app.state.campaign_signals.serve(websocket, campaign_id, guest, admit)


# --- NPCs e ganchos (só o mestre) --------------------------------------------------------


@router.get("/{campaign_id}/npcs", response_model=NpcList)
async def list_npcs(
    campaign_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> NpcList:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    return await svc.list_npcs(db, campaign)


@router.post("/{campaign_id}/npcs", status_code=status.HTTP_201_CREATED, response_model=NpcOut)
async def add_npc(
    campaign_id: int,
    body: NpcCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> NpcOut:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    npc = await svc.add_npc(db, campaign, body)
    await db.commit()
    return svc.npc_out(npc)


@router.patch("/{campaign_id}/npcs/{npc_id}", response_model=NpcOut)
async def update_npc(
    campaign_id: int,
    npc_id: int,
    body: NpcPatch,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> NpcOut:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    npc = await svc.update_npc(db, campaign, npc_id, body)
    await db.commit()
    return svc.npc_out(npc)


@router.delete("/{campaign_id}/npcs/{npc_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_npc(
    campaign_id: int,
    npc_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    portrait_file = await svc.delete_npc(db, campaign, npc_id)
    await db.commit()
    portraits.remove_portrait_file(_media_dir(request), portrait_file)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{campaign_id}/npcs/{npc_id}/portrait",
    response_model=NpcOut,
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "multipart/form-data": {
                    "schema": {
                        "type": "object",
                        "required": ["file"],
                        "properties": {"file": {"type": "string", "format": "binary"}},
                    }
                }
            },
        }
    },
)
async def upload_npc_portrait(
    campaign_id: int,
    npc_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> NpcOut:
    # O corpo é lido à mão (sem parâmetro UploadFile) para conferir acesso e tamanho antes de lê-lo.
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    svc.ensure_writable(campaign)
    npc = await svc.get_npc(db, campaign, npc_id)
    settings = request.app.state.settings
    max_bytes: int = settings.max_portrait_bytes
    portraits.check_content_length(request.headers.get("content-length"), max_bytes)

    async with request.form(max_files=1, max_fields=10) as form:
        upload = form.get("file")
        if not isinstance(upload, UploadFile):
            raise RequestValidationError(
                [{"type": "missing", "loc": ("body", "file"), "msg": "Field required", "input": None}]
            )
        content = await portraits.read_limited(upload, max_bytes)

    filename = await portraits.save_portrait(settings.media_dir, portraits.npc_stem(npc.id), content)
    old_file = await svc.set_npc_portrait(db, campaign, npc, filename)
    await db.commit()
    portraits.remove_portrait_file(settings.media_dir, old_file)
    return svc.npc_out(npc)


@router.get("/{campaign_id}/npcs/{npc_id}/portrait")
async def get_npc_portrait(
    campaign_id: int,
    npc_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FileResponse:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    npc = await svc.get_npc(db, campaign, npc_id)
    path = portraits.portrait_path(_media_dir(request), npc.portrait_file) if npc.portrait_file else None
    if path is None or not path.is_file():
        raise ApiError(404, "portrait_not_found", "Este NPC não tem foto.")
    return FileResponse(
        path,
        media_type=portraits.media_type_for(path.name),
        headers={
            "Cache-Control": "private, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.delete("/{campaign_id}/npcs/{npc_id}/portrait", status_code=status.HTTP_204_NO_CONTENT)
async def delete_npc_portrait(
    campaign_id: int,
    npc_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    svc.ensure_writable(campaign)
    npc = await svc.get_npc(db, campaign, npc_id)
    old_file = await svc.clear_npc_portrait(db, campaign, npc)
    if old_file:
        await db.commit()
        portraits.remove_portrait_file(_media_dir(request), old_file)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{campaign_id}/hooks", response_model=HookList)
async def list_hooks(
    campaign_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> HookList:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    return await svc.list_hooks(db, campaign)


@router.post("/{campaign_id}/hooks", status_code=status.HTTP_201_CREATED, response_model=HookOut)
async def add_hook(
    campaign_id: int,
    body: HookCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> HookOut:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    hook = await svc.add_hook(db, campaign, body)
    await db.commit()
    return svc.hook_out(hook)


@router.patch("/{campaign_id}/hooks/{hook_id}", response_model=HookOut)
async def update_hook(
    campaign_id: int,
    hook_id: int,
    body: HookPatch,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> HookOut:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    hook = await svc.update_hook(db, campaign, hook_id, body)
    await db.commit()
    return svc.hook_out(hook)


@router.delete("/{campaign_id}/hooks/{hook_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_hook(
    campaign_id: int,
    hook_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    await svc.delete_hook(db, campaign, hook_id)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- atmosfera (só o mestre) -------------------------------------------------------------


@router.get("/{campaign_id}/atmosphere", response_model=AtmosphereOut)
async def get_atmosphere(
    campaign_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> AtmosphereOut:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    return await svc.get_atmosphere(db, campaign)


@router.patch("/{campaign_id}/atmosphere", response_model=AtmosphereStateOut)
async def update_atmosphere(
    campaign_id: int,
    body: AtmospherePatch,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AtmosphereStateOut:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    state = await svc.update_atmosphere(db, campaign, body)
    await db.commit()
    return state


@router.post(
    "/{campaign_id}/scene-cards", status_code=status.HTTP_201_CREATED, response_model=SceneCardOut
)
async def add_scene_card(
    campaign_id: int,
    body: SceneCardCreate,
    response: Response,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SceneCardOut:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    card, created = await svc.add_scene_card(db, campaign, body)
    await db.commit()
    if not created:
        # Mesma origem: devolve o cartão que já existia.
        response.status_code = status.HTTP_200_OK
    return await svc.scene_card_response(db, campaign, card)


@router.patch("/{campaign_id}/scene-cards/{card_id}", response_model=SceneCardOut)
async def update_scene_card(
    campaign_id: int,
    card_id: int,
    body: SceneCardPatch,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SceneCardOut:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    card = await svc.update_scene_card(db, campaign, card_id, body)
    stale = await svc.cleanup_unused_images(db, campaign)
    await db.commit()
    _remove_images(request, stale)
    return await svc.scene_card_response(db, campaign, card)


@router.delete("/{campaign_id}/scene-cards/{card_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_scene_card(
    campaign_id: int,
    card_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    await svc.delete_scene_card(db, campaign, card_id)
    await db.flush()
    stale = await svc.cleanup_unused_images(db, campaign)
    await db.commit()
    _remove_images(request, stale)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{campaign_id}/threats", status_code=status.HTTP_201_CREATED, response_model=ThreatOut)
async def add_threat(
    campaign_id: int,
    body: ThreatCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ThreatOut:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    threat = await svc.add_threat(db, campaign, body)
    await db.commit()
    return svc.threat_out(threat)


@router.patch("/{campaign_id}/threats/{threat_id}", response_model=ThreatOut)
async def update_threat(
    campaign_id: int,
    threat_id: int,
    body: ThreatPatch,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ThreatOut:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    threat = await svc.update_threat(db, campaign, threat_id, body)
    await db.commit()
    return svc.threat_out(threat)


@router.delete("/{campaign_id}/threats/{threat_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_threat(
    campaign_id: int,
    threat_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    await svc.delete_threat(db, campaign, threat_id)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- cenas planejadas (só o mestre) ------------------------------------------------------


@router.post(
    "/{campaign_id}/planned-scenes",
    status_code=status.HTTP_201_CREATED,
    response_model=PlannedSceneOut,
)
async def add_planned_scene(
    campaign_id: int,
    body: PlannedSceneCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PlannedSceneOut:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    scene = await svc.add_planned_scene(db, campaign, body)
    await db.commit()
    return svc.planned_scene_out(scene)


@router.patch("/{campaign_id}/planned-scenes/{scene_id}", response_model=PlannedSceneOut)
async def update_planned_scene(
    campaign_id: int,
    scene_id: int,
    body: PlannedScenePatch,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PlannedSceneOut:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    scene = await svc.update_planned_scene(db, campaign, scene_id, body)
    stale = await svc.cleanup_unused_images(db, campaign)
    await db.commit()
    _remove_images(request, stale)
    return svc.planned_scene_out(scene)


@router.delete("/{campaign_id}/planned-scenes/{scene_id}", response_model=SceneState)
async def delete_planned_scene(
    campaign_id: int,
    scene_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SceneState:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    state = await svc.delete_planned_scene(db, campaign, scene_id)
    stale = await svc.cleanup_unused_images(db, campaign)
    await db.commit()
    _remove_images(request, stale)
    return state


@router.post("/{campaign_id}/planned-scenes/{scene_id}/play", response_model=SceneState)
async def play_planned_scene(
    campaign_id: int,
    scene_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SceneState:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    state = await svc.play_planned_scene(db, campaign, scene_id)
    stale = await svc.cleanup_unused_images(db, campaign)
    await db.commit()
    _remove_images(request, stale)
    return state


@router.post("/{campaign_id}/planned-scenes/{scene_id}/stop", response_model=SceneState)
async def stop_planned_scene(
    campaign_id: int,
    scene_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SceneState:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    state = await svc.stop_planned_scene(db, campaign, scene_id)
    stale = await svc.cleanup_unused_images(db, campaign)
    await db.commit()
    _remove_images(request, stale)
    return state


# --- imagens da cena (só o mestre) -------------------------------------------------------


@router.post(
    "/{campaign_id}/images",
    status_code=status.HTTP_201_CREATED,
    response_model=ImageOut,
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "multipart/form-data": {
                    "schema": {
                        "type": "object",
                        "required": ["file"],
                        "properties": {"file": {"type": "string", "format": "binary"}},
                    }
                }
            },
        }
    },
)
async def upload_image(
    campaign_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ImageOut:
    # Corpo lido à mão para conferir acesso, limite e tamanho antes de lê-lo.
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    await svc.ensure_image_room(db, campaign)
    settings = request.app.state.settings
    max_bytes: int = settings.max_scene_image_bytes
    portraits.check_content_length(request.headers.get("content-length"), max_bytes)

    async with request.form(max_files=1, max_fields=10) as form:
        upload = form.get("file")
        if not isinstance(upload, UploadFile):
            raise RequestValidationError(
                [{"type": "missing", "loc": ("body", "file"), "msg": "Field required", "input": None}]
            )
        content = await portraits.read_limited(upload, max_bytes)

    filename = await portraits.save_scene_image(settings.media_dir, campaign.id, content)
    try:
        image = await svc.add_image(db, campaign, filename)
        await db.commit()
    except Exception:
        portraits.remove_scene_image_file(settings.media_dir, filename)
        raise
    return ImageOut(id=image.id, url=f"/api/campaigns/{campaign.id}/images/{image.id}")


@router.get("/{campaign_id}/images/{image_id}")
async def get_image(
    campaign_id: int,
    image_id: int,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FileResponse:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    image = await svc.get_image(db, campaign, image_id)
    path = portraits.scene_image_path(_media_dir(request), image.filename)
    if not path.is_file():
        raise ApiError(404, "image_not_found", "Imagem não encontrada.")
    return FileResponse(
        path,
        media_type=portraits.media_type_for(path.name),
        headers={
            "Cache-Control": "private, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
        },
    )
