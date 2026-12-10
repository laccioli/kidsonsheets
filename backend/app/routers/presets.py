from typing import Any

from fastapi import APIRouter, Request, Response

router = APIRouter(tags=["presets"])


@router.get("/presets")
async def get_presets(request: Request, response: Response) -> dict[str, Any]:
    # Pública e só de leitura: conteúdo estático, carregado e validado uma vez no lifespan (app.state.presets).
    # Também abastece a ficha de quem testa sem conta.
    response.headers["Cache-Control"] = "public, max-age=3600"
    return request.app.state.presets
