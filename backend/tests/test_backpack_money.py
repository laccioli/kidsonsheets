"""Rodada D6: favorito na mochila e dinheiro da ficha (API 1.13)."""
import json

import pytest
import sqlalchemy as sa

from helpers import data_with, deep, new_sheet, put_sheet


def item(**extra):
    return {"id": "i1", "name": "Lanterna", **extra}


def test_grava_e_le_favorite_e_money(client):
    sheet = new_sheet(client, data_with(backpack=[item(favorite=True)], money=12.5))
    got = client.get(f"/api/sheets/{sheet['id']}").json()["data"]
    assert got["backpack"][0]["favorite"] is True and got["money"] == 12.5


def test_ficha_sem_os_campos_le_padrao(client, tmp_path):
    sheet = new_sheet(client, data_with(backpack=[item(favorite=True)], money=3))
    engine = sa.create_engine("sqlite:///" + (tmp_path / "t.sqlite3").as_posix())
    with engine.begin() as conn:
        raw = json.loads(conn.execute(sa.text("SELECT data FROM sheets")).scalar_one())
        del raw["money"]
        del raw["backpack"][0]["favorite"]
        conn.execute(sa.text("UPDATE sheets SET data = :d"), {"d": json.dumps(raw)})
    engine.dispose()
    got = client.get(f"/api/sheets/{sheet['id']}").json()["data"]
    assert got["money"] == 0 and got["backpack"][0]["favorite"] is False


@pytest.mark.parametrize("value", [-0.01, 1000000, 999999.999, "abc", "12", True, None])
def test_money_invalido_da_422(client, value):
    resp = client.post("/api/sheets", json={"data": data_with(money=value)})
    assert resp.status_code == 422


def test_money_limites_e_arredondamento(client):
    assert new_sheet(client, data_with(money=0))["data"]["money"] == 0
    assert new_sheet(client, data_with(money=999999.99))["data"]["money"] == 999999.99
    assert new_sheet(client, data_with(money=10.005))["data"]["money"] in (10.0, 10.01)
    assert new_sheet(client, data_with(money=1.234))["data"]["money"] == 1.23




def test_cartao_publico_nao_tem_mochila_nem_dinheiro():
    from app.schemas.campaign import PublicSheetCard, QuickSheetCard

    for model in (PublicSheetCard, QuickSheetCard):
        assert "money" not in model.model_fields and "backpack" not in model.model_fields


@pytest.mark.parametrize("value", [float("inf"), float("-inf"), float("nan")])
def test_money_nao_finito_da_422_e_nao_500(client, value):
    body = json.dumps({"data": data_with(money=value)})  # sai como Infinity / NaN no texto
    resp = client.post("/api/sheets", content=body, headers={"Content-Type": "application/json"})
    assert resp.status_code == 422
