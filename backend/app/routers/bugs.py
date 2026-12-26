"""Relatos de bug: envio por qualquer usuário logado."""

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ApiError
from app.db.engine import get_db
from app.db.models import BugReport, User
from app.schemas.bug import BugReportCreate, BugReportCreated
from app.services.auth import get_current_user

router = APIRouter(prefix="/bug-reports", tags=["bug-reports"])


@router.post("", status_code=status.HTTP_201_CREATED, response_model=BugReportCreated)
async def create_bug_report(
    body: BugReportCreate,
    request: Request,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> BugReportCreated:
    limiter = request.app.state.bug_limiter
    key = str(user.id)
    if limiter.is_blocked(key):
        raise ApiError(429, "too_many_attempts", "Muitos relatos em pouco tempo. Tente de novo mais tarde.")
    report = BugReport(
        user_id=user.id,
        username=user.username,
        message=body.message,
        page=body.page[:300],
        screen=body.screen,
        user_agent=(request.headers.get("user-agent") or "")[:400],
    )
    db.add(report)
    await db.commit()
    limiter.record_failure(key)  # o limitador conta cada envio
    return BugReportCreated(id=report.id)
