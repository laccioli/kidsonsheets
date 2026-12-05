"""Retrato (contrato 5.3)."""
import pytest

from helpers import JPEG, PNG, WEBP, blank_data, code_of, data_with, new_sheet

CACHE = "private, max-age=31536000, immutable"


def upload(client, sid, name, content, mime="application/octet-stream"):
    return client.post(f"/api/sheets/{sid}/portrait", files={"file": (name, content, mime)})


def portrait_files(media_dir):
    pasta = media_dir / "portraits"
    return sorted(p.name for p in pasta.iterdir()) if pasta.exists() else []


@pytest.mark.parametrize("name,content,mime,ext", [
    ("a.png", PNG, "image/png", "png"),
    ("a.jpg", JPEG, "image/jpeg", "jpg"),
    ("a.webp", WEBP, "image/webp", "webp"),
])
def test_envio_e_leitura_de_cada_formato(client, name, content, mime, ext):
    sid = new_sheet(client)["id"]
    resp = upload(client, sid, name, content, mime)
    assert resp.status_code == 200
    assert resp.json() == {"portrait_url": f"/api/sheets/{sid}/portrait?v=1"}

    got = client.get(f"/api/sheets/{sid}/portrait")
    assert got.status_code == 200
    assert got.content == content
    assert got.headers["content-type"].split(";")[0] == mime
    assert got.headers["x-content-type-options"] == "nosniff"
    assert got.headers["cache-control"] == CACHE


def test_get_pela_url_devolvida_com_query(client):
    sid = new_sheet(client)["id"]
    url = upload(client, sid, "a.png", PNG, "image/png").json()["portrait_url"]
    assert client.get(url).content == PNG


def test_segundo_envio_vira_v2_e_troca_o_arquivo(client, media_dir):
    sid = new_sheet(client)["id"]
    assert upload(client, sid, "a.png", PNG, "image/png").json()["portrait_url"].endswith("?v=1")
    segundo = upload(client, sid, "b.jpg", JPEG, "image/jpeg")
    assert segundo.json()["portrait_url"] == f"/api/sheets/{sid}/portrait?v=2"
    got = client.get(f"/api/sheets/{sid}/portrait")
    assert got.content == JPEG and got.headers["content-type"].startswith("image/jpeg")
    # O arquivo anterior (formato diferente) foi apagado.
    assert len(portrait_files(media_dir)) == 1


def test_envio_atualiza_a_ficha_sem_mudar_a_version(client):
    sheet = new_sheet(client, data_with(**{"identity.name": "Foto"}))
    upload(client, sheet["id"], "a.png", PNG, "image/png")
    lida = client.get(f"/api/sheets/{sheet['id']}").json()
    assert lida["version"] == 1
    assert lida["portrait_url"] == f"/api/sheets/{sheet['id']}/portrait?v=1"
    assert lida["data"] == sheet["data"]
    assert lida["updated_at"] >= sheet["updated_at"]
    resumo = client.get("/api/sheets").json()[0]
    assert resumo["portrait_url"] == lida["portrait_url"] and resumo["version"] == 1
    # E um PUT com a version original ainda vale.
    assert client.put(f"/api/sheets/{sheet['id']}", json={"version": 1, "data": blank_data()}).status_code == 200


def test_arquivo_de_texto_com_nome_png_da_415(client, media_dir):
    sid = new_sheet(client)["id"]
    resp = upload(client, sid, "foto.png", b"isto nao e uma imagem, apenas texto", "image/png")
    assert resp.status_code == 415
    assert code_of(resp) == "unsupported_image"
    assert client.get(f"/api/sheets/{sid}").json()["portrait_url"] is None
    assert portrait_files(media_dir) == []


@pytest.mark.parametrize("content", [b"", b"GIF89a" + b"\x00" * 20, b"BM" + b"\x00" * 30])
def test_formatos_nao_aceitos_dao_415(client, content):
    sid = new_sheet(client)["id"]
    assert upload(client, sid, "x.png", content, "image/png").status_code == 415


def test_png_com_nome_txt_e_aceito_pelos_bytes(client):
    sid = new_sheet(client)["id"]
    resp = upload(client, sid, "x.txt", PNG, "text/plain")
    assert resp.status_code == 200
    got = client.get(f"/api/sheets/{sid}/portrait")
    assert got.headers["content-type"].startswith("image/png")


def test_acima_do_limite_da_413_e_no_limite_passa(make_client, media_dir):
    from helpers import register

    c = make_client(max_portrait_bytes=1024)
    register(c)
    sid = new_sheet(c)["id"]
    grande = PNG + b"\x00" * (1024 - len(PNG) + 1)
    assert len(grande) == 1025
    resp = upload(c, sid, "g.png", grande, "image/png")
    assert resp.status_code == 413
    assert code_of(resp) == "portrait_too_large"
    assert c.get(f"/api/sheets/{sid}").json()["portrait_url"] is None
    assert portrait_files(media_dir) == []

    exato = grande[:1024]
    assert upload(c, sid, "g.png", exato, "image/png").status_code == 200


def test_413_nao_apaga_o_retrato_anterior(make_client):
    from helpers import register

    c = make_client(max_portrait_bytes=1024)
    register(c)
    sid = new_sheet(c)["id"]
    upload(c, sid, "a.png", PNG, "image/png")
    assert upload(c, sid, "g.png", PNG + b"\x00" * 2000, "image/png").status_code == 413
    assert c.get(f"/api/sheets/{sid}/portrait").content == PNG


def test_envio_sem_campo_file_da_422(client):
    sid = new_sheet(client)["id"]
    resp = client.post(f"/api/sheets/{sid}/portrait", data={"outro": "x"})
    assert resp.status_code == 422


def test_ficha_sem_retrato_da_404_portrait_not_found(client):
    sid = new_sheet(client)["id"]
    resp = client.get(f"/api/sheets/{sid}/portrait")
    assert resp.status_code == 404
    assert code_of(resp) == "portrait_not_found"


def test_remover_retrato(client, media_dir):
    sid = new_sheet(client)["id"]
    upload(client, sid, "a.png", PNG, "image/png")
    assert len(portrait_files(media_dir)) == 1
    resp = client.delete(f"/api/sheets/{sid}/portrait")
    assert resp.status_code == 204
    got = client.get(f"/api/sheets/{sid}/portrait")
    assert got.status_code == 404 and code_of(got) == "portrait_not_found"
    assert client.get(f"/api/sheets/{sid}").json()["portrait_url"] is None
    assert portrait_files(media_dir) == []
    # Também responde 204 quando não há retrato.
    assert client.delete(f"/api/sheets/{sid}/portrait").status_code == 204


def test_apagar_a_ficha_apaga_o_arquivo(client, media_dir):
    a = new_sheet(client)["id"]
    b = new_sheet(client)["id"]
    upload(client, a, "a.png", PNG, "image/png")
    upload(client, b, "b.jpg", JPEG, "image/jpeg")
    assert len(portrait_files(media_dir)) == 2
    assert client.delete(f"/api/sheets/{a}").status_code == 204
    restantes = portrait_files(media_dir)
    assert len(restantes) == 1
    assert restantes[0].startswith(b)


def test_arquivo_fica_em_portraits_com_o_id_da_ficha(client, media_dir):
    sid = new_sheet(client)["id"]
    upload(client, sid, "a.png", PNG, "image/png")
    assert (media_dir / "portraits" / f"{sid}.png").read_bytes() == PNG


@pytest.mark.parametrize("filename", [
    "..\\..\\x.png", "../../x.png", "..%2f..%2fx.png", "C:\\Windows\\x.png", "/etc/x.png", "a/../../x.png",
])
def test_nome_malicioso_nao_escreve_fora_de_portraits(client, tmp_path, media_dir, filename):
    sid = new_sheet(client)["id"]
    resp = upload(client, sid, filename, PNG, "image/png")
    assert resp.status_code == 200
    portraits = (media_dir / "portraits").resolve()
    for arquivo in tmp_path.rglob("*"):
        if arquivo.is_file() and arquivo.suffix.lower() in {".png", ".jpg", ".webp"}:
            assert portraits in arquivo.resolve().parents, f"arquivo fora de portraits: {arquivo}"
            assert arquivo.name.startswith(sid)
    assert not (tmp_path / "x.png").exists()
    assert not (tmp_path.parent / "x.png").exists()
    assert client.get(f"/api/sheets/{sid}/portrait").content == PNG
