"""Auxiliares dos testes: bytes de imagem mínimos e atalhos de API (caixa-preta)."""
import copy

from app.schemas.sheet import SheetData

PASSWORD = "senha-forte-123"

# Cabeçalhos mínimos reconhecidos só pelos bytes iniciais (sem Pillow).
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR" + b"\x00" * 24
JPEG = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00" + b"\x00" * 24 + b"\xff\xd9"
WEBP = b"RIFF" + (28).to_bytes(4, "little") + b"WEBPVP8 " + b"\x00" * 20


def blank_data() -> dict:
    """Ficha em branco como o servidor a entende (contrato, seção 4)."""
    return SheetData().model_dump(mode="json")


def data_with(**changes) -> dict:
    """Ficha em branco com alterações por caminho pontilhado: data_with(**{"identity.name": "Zé"})."""
    data = blank_data()
    for path, value in changes.items():
        set_path(data, path, value)
    return data


def set_path(data: dict, path: str, value) -> dict:
    """Grava `value` em `path` (ex.: "details.fears"). Mexe no dict recebido."""
    node = data
    parts = path.split(".")
    for part in parts[:-1]:
        node = node[int(part)] if isinstance(node, list) else node[part]
    last = parts[-1]
    if isinstance(node, list):
        node[int(last)] = value
    else:
        node[last] = value
    return data


def deep(data: dict) -> dict:
    return copy.deepcopy(data)


def register(client, username: str = "alice", password: str = PASSWORD):
    return client.post("/api/auth/register", json={"username": username, "password": password})


def login(client, username: str = "alice", password: str = PASSWORD):
    return client.post("/api/auth/login", json={"username": username, "password": password})


def token_of(client) -> str | None:
    return client.cookies.get("kob_session")


def use_token(client, token: str | None) -> None:
    """Troca a sessão do cliente (cada usuário tem o seu cookie)."""
    client.cookies.clear()
    if token:
        client.cookies.set("kob_session", token)


def create_sheet(client, data: dict | None = None):
    body = {} if data is None else {"data": data}
    return client.post("/api/sheets", json=body)


def new_sheet(client, data: dict | None = None) -> dict:
    resp = create_sheet(client, data)
    assert resp.status_code == 201, resp.text
    return resp.json()


def code_of(resp) -> str | None:
    """Código de erro do contrato: {"detail": {"code": ...}}."""
    try:
        return resp.json()["detail"]["code"]
    except (KeyError, TypeError, ValueError):
        return None


# --- mesas (campanhas) ---------------------------------------------------------------------


def add_user(client, username: str) -> str:
    """Cadastra outro usuário e devolve a sessão dele; o cliente fica com a sessão que tinha."""
    previous = token_of(client)
    client.cookies.clear()
    resp = register(client, username)
    assert resp.status_code == 201, resp.text
    token = token_of(client)
    use_token(client, previous)
    return token


def create_campaign(client, name: str = "Mesa Teste", **extra):
    return client.post("/api/campaigns", json={"name": name, **extra})


def new_campaign(client, name: str = "Mesa Teste", **extra) -> dict:
    resp = create_campaign(client, name, **extra)
    assert resp.status_code == 201, resp.text
    return resp.json()


def join_campaign(client, code: str):
    return client.post("/api/campaigns/join", json={"code": code})


def link_sheet(client, campaign_id: int, sheet_id: str | None):
    return client.put(f"/api/campaigns/{campaign_id}/my-sheet", json={"sheet_id": sheet_id})


def put_sheet(client, sheet: dict, data: dict):
    return client.put(f"/api/sheets/{sheet['id']}", json={"version": sheet["version"], "data": data})
