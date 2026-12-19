"""Rotas de mesas. Quem não é membro recebe 404 em toda rota com `{id}`."""

from fastapi import APIRouter, Depends, Query, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.engine import get_db
from app.db.models import User
from app.schemas.campaign import (
    CampaignCreate,
    CampaignOut,
    CampaignPatch,
    CampaignSummary,
    InviteOut,
    JoinBody,
    MySheetBody,
    RollCreate,
    RollList,
    RollOut,
)
from app.schemas.sheet import SheetOut, SheetUpdate
from app.services import campaigns as svc
from app.services.auth import get_current_user

router = APIRouter(prefix="/campaigns", tags=["campaigns"])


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
    campaign_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> Response:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    await svc.delete_campaign(db, campaign)
    await db.commit()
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
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> RollOut:
    campaign, member = await svc.get_campaign_and_member(db, user, campaign_id)
    roll = await svc.add_roll(db, user, campaign, member, body)
    await db.commit()
    return svc.roll_out(roll)


@router.get("/{campaign_id}/rolls", response_model=RollList)
async def list_rolls(
    campaign_id: int,
    after: int = Query(default=0, ge=0),
    limit: int = Query(default=30, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> RollList:
    campaign = await svc.get_gm_campaign(db, user, campaign_id)
    return await svc.list_rolls(db, campaign, after, limit)
