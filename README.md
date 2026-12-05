# KoB Sheets

Fichas de personagem para o RPG *Kids on Bikes* (2ª edição): login, lista de fichas e a ficha completa (atributos com dados, tokens, forças, bicicleta, mochila, relações e caderno de anotações).

Projeto de fã, sem vínculo com a editora do jogo. Os presets de arquétipos, forças e faixas de idade em `backend/app/data/presets/` são um rascunho escrito com palavras próprias (`review_status: "draft"`) e precisam ser conferidos com o livro.

## Como rodar

Requisitos: Python 3.14 e Node.js. Os scripts são para PowerShell no Windows.

```powershell
.\scripts\setup.ps1          # cria o .venv do backend e instala as dependências (backend e frontend)
.\scripts\dev.ps1            # desenvolvimento: API em http://127.0.0.1:8000 e Vite em outra janela
.\scripts\serve.ps1          # build do frontend + API servindo tudo em http://127.0.0.1:8000
.\scripts\serve.ps1 -Port 8080
.\scripts\test.ps1           # testes do backend (pytest)
.\scripts\build.ps1          # só o build do frontend
```

O banco (`backend/data/kob.sqlite3`) e os retratos (`backend/data/media/`) são criados na primeira subida. As migrações do Alembic rodam sozinhas ao iniciar.

## Configuração

Variáveis de ambiente com o prefixo `KOB_`, ou um arquivo `backend/.env` (modelo em `backend/.env.example`). As principais:

| Variável | Padrão | Para quê |
| :-- | :-- | :-- |
| `KOB_DATABASE_URL` | `sqlite+aiosqlite:///./data/kob.sqlite3` | banco |
| `KOB_MEDIA_DIR` | `./data/media` | retratos enviados |
| `KOB_COOKIE_SECURE` | `false` | ligar (`true`) quando o site estiver em HTTPS |
| `KOB_REGISTRATION_ENABLED` | `true` | trava geral: com `false` ninguém se cadastra, nem com código |
| `KOB_REGISTRATION_DEFAULT_MODE` | `invite` | modo do cadastro enquanto o painel não escolheu: `invite` (só com código de convite) ou `open` |
| `KOB_INVITE_MAX_ATTEMPTS` / `KOB_INVITE_WINDOW_SECONDS` | `20` / `300` | limite de códigos errados por endereço |
| `KOB_ADMIN_USERNAME` | `admin` | nome da conta exclusiva do administrador (nome reservado no cadastro) |
| `KOB_ADMIN_PASSWORD` | vazio | senha do administrador (12 a 128 caracteres); vazia = sem administrador. Ao subir, o servidor cria a conta ou ajusta a senha para a da variável |
| `KOB_SESSION_DAYS` | `30` | duração do login |

Os caminhos relativos partem de `backend/`: o `uvicorn` tem de ser iniciado dessa pasta (os scripts já fazem isso).

## Publicar na Discloud

```powershell
backend\.venv\Scripts\python.exe scripts\package_discloud.py   # gera _deploy\kidsonsheets.zip (--no-build pula o npm)
```

O passo a passo do envio e o teste de persistência estão em `docs/deploy_discloud.md`.

## Estrutura

```
backend/    API FastAPI (app/), migrações (alembic/) e testes (tests/)
frontend/   SPA React + TypeScript + Vite + Tailwind
scripts/    atalhos PowerShell
docs/       contrato técnico (contract.md)
```

O contrato em `docs/contract.md` descreve o modelo da ficha (`SheetData`), as rotas da API e o comportamento do frontend.

## Próximas etapas

Campanhas, vínculo de personagens à campanha, área do mestre e integração de iniciativa com o bot Abaddon no Discord. O modelo de dados já reserva os campos para isso (`campaign_id`, `kind`, `discord_id`).
