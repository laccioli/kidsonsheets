"""Fixtures: uma aplicação nova por teste, com banco e mídia em tmp_path."""
from contextlib import ExitStack

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app

from helpers import PASSWORD, register, token_of, use_token


@pytest.fixture
def media_dir(tmp_path):
    return tmp_path / "media"


@pytest.fixture
def make_client(tmp_path, media_dir):
    """Fábrica de clientes (lifespan ativo). Aceita overrides de Settings."""
    stack = ExitStack()

    def build(**overrides) -> TestClient:
        settings = Settings(
            _env_file=None,
            **{
                "database_url": "sqlite+aiosqlite:///" + (tmp_path / "t.sqlite3").as_posix(),
                "media_dir": media_dir,
                "frontend_dist": None,
                "registration_default_mode": "open",
                **overrides,
            },
        )
        return stack.enter_context(TestClient(create_app(settings)))

    yield build
    stack.close()


@pytest.fixture
def anon(make_client):
    """Cliente sem sessão."""
    return make_client()


@pytest.fixture
def client(anon):
    """Cliente já logado como `alice`."""
    resp = register(anon, "alice")
    assert resp.status_code == 201, resp.text
    return anon


@pytest.fixture
def alice_token(client):
    return token_of(client)


@pytest.fixture
def bob_token(client, alice_token):
    """Cadastra o segundo usuário e devolve a sessão dele; o cliente volta para alice."""
    resp = register(client, "bob")
    assert resp.status_code == 201, resp.text
    token = token_of(client)
    use_token(client, alice_token)
    return token
