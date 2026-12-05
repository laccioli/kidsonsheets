from typing import Any

from fastapi import APIRouter, Depends, Request

from app.services.auth import get_current_user

router = APIRouter(tags=["presets"], dependencies=[Depends(get_current_user)])


@router.get("/presets")
async def get_presets(request: Request) -> dict[str, Any]:
    # Carregado e validado uma vez no lifespan (app.state.presets).
    return request.app.state.presets
