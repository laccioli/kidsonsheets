# Modo desenvolvimento: abre o backend (uvicorn --reload, porta 8000) e o Vite em duas janelas novas.
# Rode no seu terminal; as janelas ficam abertas até você fechá-las.
$ErrorActionPreference = 'Stop'
$raiz     = Split-Path -Parent $PSScriptRoot
$backend  = Join-Path $raiz 'backend'
$frontend = Join-Path $raiz 'frontend'
$python   = Join-Path $backend '.venv\Scripts\python.exe'

if (-not (Test-Path -LiteralPath $python)) { throw 'backend\.venv não encontrado. Rode .\scripts\setup.ps1.' }
if (-not (Test-Path -LiteralPath (Join-Path $frontend 'package.json'))) { throw 'frontend\package.json não existe ainda.' }

# Comandos das janelas (caminhos entre aspas simples: a pasta do usuário tem espaço).
$cmdBackend  = "Set-Location -LiteralPath '$backend'; & '$python' -m uvicorn app.main:app --reload --port 8000"
$cmdFrontend = "Set-Location -LiteralPath '$frontend'; & npm.cmd run dev"

Start-Process powershell.exe -ArgumentList '-NoExit', '-Command', $cmdBackend
Start-Process powershell.exe -ArgumentList '-NoExit', '-Command', $cmdFrontend

Write-Host 'Backend:  http://127.0.0.1:8000  (docs em /docs)'
Write-Host 'Frontend: http://localhost:5173  (o Vite faz proxy de /api para o backend)'
