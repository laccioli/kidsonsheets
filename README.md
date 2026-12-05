# Kids on Sheets

Fichas de personagem online para o RPG *Kids on Bikes* (2ª edição). No código e nos documentos o projeto aparece como `kob-sheets`.

**No ar:** <https://kidsonsheets.discloud.dev> (hospedado na Discloud). O site é de uso pessoal: para criar conta é preciso um código de convite.

O que já tem:

- **Ficha completa:** atributos com dados, tokens, forças, bicicleta, mochila, relações, retrato e caderno de anotações.
- **Mesas:** o mestre cria a mesa e passa um código; os jogadores entram e vinculam uma ficha. O mestre abre, lê (caderno incluído) e edita as fichas vinculadas à mesa dele; os jogadores veem dos outros só o cartão público.
- **Relato de bug:** botão de inseto na barra de topo; os relatos ficam no painel do administrador.
- **Linhas e véus:** texto da mesa visível para todos os membros. As linhas e véus de cada ficha ficam só com o dono e com o mestre.
- **Contas:** login por sessão, cadastro por código de convite (o site pode ser aberto ou fechado) e painel do administrador para redefinir senha e excluir conta.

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

## O que ainda falta

- **Cenas e batalhas com NPCs:** o mestre monta a cena, põe NPCs e conduz o confronto pela mesa.
- **Integração com o Abaddon:** ligar a mesa ao [bot de Discord](https://github.com/laccioli/abaddon-bot) (iniciativa e rolagens). O modelo de dados já reserva os campos para isso (`kind`, `discord_id`).
- **Quadro de investigação da mesa** (o *criminal board*): pistas, fotos e ligações num quadro que todos da mesa editam ao mesmo tempo.
