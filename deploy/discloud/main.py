"""Lançador do Kids on Sheets na Discloud (roda na raiz do pacote)."""

import os
from pathlib import Path

# Os padrões (./data/..., alembic.ini) são relativos à pasta da aplicação.
os.chdir(Path(__file__).resolve().parent)

# setdefault: variáveis definidas no painel da Discloud sempre vencem.
os.environ.setdefault("KOB_FRONTEND_DIST", "web")
os.environ.setdefault("KOB_COOKIE_SECURE", "true")

import uvicorn  # noqa: E402

if __name__ == "__main__":
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=int(os.environ.get("PORT", "8080")),
        proxy_headers=True,
        forwarded_allow_ips="*",
        # A conexão ao vivo do quadro só troca mensagens curtas: teto baixo e sem compressão.
        ws_max_size=4096,
        ws_per_message_deflate=False,
        log_level="info",
    )
