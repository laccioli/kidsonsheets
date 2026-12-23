"""Retratos e imagens da cena: formato detectado pelos bytes iniciais.

Retratos gravados como `{sheet_id}.{ext}` (fichas) ou `npc-{npc_id}.{ext}` (NPCs da mesa);
imagens da cena e fotos do quadro como `{campaign_id}-{aleatório}.{ext}`, nome que nunca se repete."""

import asyncio
import os
import secrets
from dataclasses import dataclass
from pathlib import Path

from starlette.datastructures import UploadFile

from app.core.errors import ApiError

CHUNK_SIZE = 64 * 1024
# Folga para os cabeçalhos do multipart na checagem prévia de Content-Length.
MULTIPART_OVERHEAD = 16 * 1024


@dataclass(frozen=True)
class ImageFormat:
    ext: str
    media_type: str


JPEG = ImageFormat("jpg", "image/jpeg")
PNG = ImageFormat("png", "image/png")
WEBP = ImageFormat("webp", "image/webp")
MEDIA_TYPES = {fmt.ext: fmt.media_type for fmt in (JPEG, PNG, WEBP)}


def too_large(max_bytes: int) -> ApiError:
    return ApiError(
        413,
        "portrait_too_large",
        f"A imagem passa do limite de {max_bytes // (1024 * 1024)} MB.",
        max_bytes=max_bytes,
    )


def detect_format(head: bytes) -> ImageFormat | None:
    if head.startswith(b"\xff\xd8\xff"):
        return JPEG
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return PNG
    if len(head) >= 12 and head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return WEBP
    return None


def check_content_length(header: str | None, max_bytes: int) -> None:
    """Recusa cedo, antes de ler o corpo, quando o tamanho declarado já passa do limite."""
    if header is None:
        return
    try:
        declared = int(header)
    except ValueError:
        return
    if declared > max_bytes + MULTIPART_OVERHEAD:
        raise too_large(max_bytes)


async def read_limited(upload: UploadFile, max_bytes: int) -> bytes:
    """Lê em blocos e para assim que passar do limite (nunca guarda mais que limite + 1 bloco)."""
    buffer = bytearray()
    while True:
        chunk = await upload.read(CHUNK_SIZE)
        if not chunk:
            break
        buffer += chunk
        if len(buffer) > max_bytes:
            raise too_large(max_bytes)
    return bytes(buffer)


def portraits_dir(media_dir: Path) -> Path:
    return media_dir / "portraits"


def _write_file(directory: Path, filename: str, content: bytes) -> None:
    directory.mkdir(parents=True, exist_ok=True)
    tmp = directory / f".{filename}.tmp"
    tmp.write_bytes(content)
    os.replace(tmp, directory / filename)


def npc_stem(npc_id: int) -> str:
    """Nome-base da foto de NPC; o prefixo não colide com o UUID das fichas."""
    return f"npc-{npc_id}"


async def save_portrait(media_dir: Path, stem: str, content: bytes) -> str:
    """Valida o formato e grava como `{stem}.{ext}`; devolve o nome do arquivo.

    `stem` é o id da ficha ou `npc_stem(id)`; nada do nome enviado vai para o disco.
    """
    fmt = detect_format(content[:16])
    if fmt is None:
        raise ApiError(415, "unsupported_image", "Formato de imagem não aceito. Use JPEG, PNG ou WebP.")
    filename = f"{stem}.{fmt.ext}"
    await asyncio.to_thread(_write_file, portraits_dir(media_dir), filename, content)
    return filename


def remove_portrait_file(media_dir: Path, filename: str | None) -> None:
    if not filename:
        return
    # O nome vem do banco (`{uuid}.{ext}` ou `npc-{id}.{ext}`); `name` impede sair da pasta mesmo assim.
    path = portraits_dir(media_dir) / Path(filename).name
    try:
        path.unlink()
    except FileNotFoundError:
        pass


def portrait_path(media_dir: Path, filename: str) -> Path:
    return portraits_dir(media_dir) / Path(filename).name


def media_type_for(filename: str) -> str:
    return MEDIA_TYPES.get(Path(filename).suffix.lstrip("."), "application/octet-stream")


# --- imagens da cena (pistas), guardadas como vieram ---------------------------------------


def scene_images_dir(media_dir: Path) -> Path:
    return media_dir / "scene-images"


async def _save_random(directory: Path, campaign_id: int, content: bytes) -> str:
    """Valida o formato e grava com nome que nunca se repete; devolve o nome do arquivo."""
    fmt = detect_format(content[:16])
    if fmt is None:
        raise ApiError(415, "unsupported_image", "Formato de imagem não aceito. Use JPEG, PNG ou WebP.")
    filename = f"{campaign_id}-{secrets.token_hex(12)}.{fmt.ext}"
    await asyncio.to_thread(_write_file, directory, filename, content)
    return filename


async def save_scene_image(media_dir: Path, campaign_id: int, content: bytes) -> str:
    return await _save_random(scene_images_dir(media_dir), campaign_id, content)


def scene_image_path(media_dir: Path, filename: str) -> Path:
    return scene_images_dir(media_dir) / Path(filename).name


def remove_scene_image_file(media_dir: Path, filename: str | None) -> None:
    if not filename:
        return
    try:
        scene_image_path(media_dir, filename).unlink()
    except FileNotFoundError:
        pass


# --- fotos do quadro de investigação -------------------------------------------------------


def board_images_dir(media_dir: Path) -> Path:
    return media_dir / "board-images"


async def save_board_image(media_dir: Path, campaign_id: int, content: bytes) -> str:
    return await _save_random(board_images_dir(media_dir), campaign_id, content)


def board_image_path(media_dir: Path, filename: str) -> Path:
    return board_images_dir(media_dir) / Path(filename).name


def remove_board_image_file(media_dir: Path, filename: str | None) -> None:
    if not filename:
        return
    try:
        board_image_path(media_dir, filename).unlink()
    except FileNotFoundError:
        pass
