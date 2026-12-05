def test_health_ok_sem_sessao(anon):
    resp = anon.get("/api/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok", "version": "1.11.0"}


def test_health_com_sessao(client):
    assert client.get("/api/health").json() == {"status": "ok", "version": "1.11.0"}
