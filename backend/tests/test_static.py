"""Frontend estático e cabeçalhos de segurança (contrato 5.5)."""
import pytest

from helpers import register

CSP = (
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; "
    "font-src 'self' data:; frame-ancestors 'none'"
)
INDEX = "<!doctype html><html><body><div id='root'>SPA-INDEX-MARCADOR</div></body></html>"
ASSET = "console.log('asset-marcador');"


@pytest.fixture
def dist(tmp_path):
    pasta = tmp_path / "fake_dist"
    (pasta / "assets").mkdir(parents=True)
    (pasta / "index.html").write_text(INDEX, encoding="utf-8")
    (pasta / "assets" / "app.js").write_text(ASSET, encoding="utf-8")
    return pasta


@pytest.fixture
def spa(make_client, dist):
    c = make_client(frontend_dist=dist)
    assert register(c).status_code == 201
    return c


def test_raiz_devolve_o_index(spa):
    resp = spa.get("/")
    assert resp.status_code == 200
    assert "SPA-INDEX-MARCADOR" in resp.text
    assert resp.headers["content-type"].startswith("text/html")


@pytest.mark.parametrize("rota", ["/sheets/abc", "/login", "/uma/rota/funda/da/spa"])
def test_rotas_da_spa_devolvem_o_index(spa, rota):
    resp = spa.get(rota)
    assert resp.status_code == 200
    assert "SPA-INDEX-MARCADOR" in resp.text


def test_index_serve_sem_sessao(make_client, dist):
    c = make_client(frontend_dist=dist)
    assert "SPA-INDEX-MARCADOR" in c.get("/login").text


def test_arquivo_estatico_e_servido(spa):
    resp = spa.get("/assets/app.js")
    assert resp.status_code == 200
    assert resp.text == ASSET
    assert "SPA-INDEX-MARCADOR" not in resp.text


def test_api_desconhecida_segue_404_em_json(spa):
    resp = spa.get("/api/nao-existe")
    assert resp.status_code == 404
    assert resp.headers["content-type"].startswith("application/json")
    assert "SPA-INDEX-MARCADOR" not in resp.text


def test_api_continua_funcionando_com_o_front(spa):
    assert spa.get("/api/health").json() == {"status": "ok", "version": "1.13.0"}
    assert spa.get("/api/sheets").json() == []


def test_cabecalhos_de_seguranca_no_html_com_csp(spa):
    resp = spa.get("/")
    assert resp.headers["x-content-type-options"] == "nosniff"
    assert resp.headers["referrer-policy"] == "same-origin"
    assert resp.headers["x-frame-options"] == "DENY"
    assert resp.headers["content-security-policy"] == CSP


def test_cabecalhos_de_seguranca_na_api_sem_csp(spa):
    for url in ("/api/health", "/api/sheets", "/api/nao-existe"):
        resp = spa.get(url)
        assert resp.headers["x-content-type-options"] == "nosniff", url
        assert resp.headers["referrer-policy"] == "same-origin", url
        assert resp.headers["x-frame-options"] == "DENY", url
        assert "content-security-policy" not in resp.headers, url


def test_cabecalhos_em_erro_401_e_no_asset(spa):
    asset = spa.get("/assets/app.js")
    spa.cookies.clear()
    resp = spa.get("/api/sheets")
    assert resp.status_code == 401
    assert resp.headers["x-frame-options"] == "DENY"
    assert asset.headers["x-content-type-options"] == "nosniff"
    assert "content-security-policy" not in asset.headers


def test_hsts_so_com_cookie_seguro(make_client, dist):
    local = make_client(frontend_dist=dist)
    for url in ("/", "/api/health"):
        assert "strict-transport-security" not in local.get(url).headers, url


def test_hsts_em_producao(tmp_path, media_dir, dist):
    from fastapi.testclient import TestClient

    from app.core.config import Settings
    from app.main import create_app

    settings = Settings(
        _env_file=None,
        database_url="sqlite+aiosqlite:///" + (tmp_path / "hsts.sqlite3").as_posix(),
        media_dir=media_dir,
        frontend_dist=dist,
        cookie_secure=True,
    )
    with TestClient(create_app(settings)) as prod:
        for url in ("/", "/api/health", "/assets/app.js", "/api/sheets"):
            assert prod.get(url).headers["strict-transport-security"] == "max-age=31536000", url


def test_sem_frontend_a_api_funciona_sozinha(client):
    assert client.get("/api/health").status_code == 200
    assert client.post("/api/sheets", json={}).status_code == 201
    resp = client.get("/api/health")
    assert resp.headers["x-content-type-options"] == "nosniff"
    assert resp.headers["referrer-policy"] == "same-origin"
    assert resp.headers["x-frame-options"] == "DENY"


def test_pasta_sem_index_html_a_api_funciona(make_client, tmp_path):
    vazia = tmp_path / "dist_vazia"
    vazia.mkdir()
    c = make_client(frontend_dist=vazia)
    assert c.get("/api/health").status_code == 200
