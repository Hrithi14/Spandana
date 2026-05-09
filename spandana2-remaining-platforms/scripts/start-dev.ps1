param(
  [int]$BackendPort = 8000,
  [int]$FrontendPort = 5173
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Backend = Join-Path $Root "backend"
$Frontend = Join-Path $Root "frontend"

if (-not (Test-Path (Join-Path $Backend ".env"))) {
  Copy-Item (Join-Path $Backend ".env.example") (Join-Path $Backend ".env")
}

if (-not (Test-Path (Join-Path $Frontend ".env"))) {
  Copy-Item (Join-Path $Frontend ".env.example") (Join-Path $Frontend ".env")
}

if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
  throw "Python is not available on PATH. Install Python 3.12, then run this script again."
}

if (-not (Test-Path (Join-Path $Backend ".venv"))) {
  Push-Location $Backend
  python -m venv .venv
  .\.venv\Scripts\python.exe -m pip install -r requirements.txt
  Pop-Location
}

if (-not (Test-Path (Join-Path $Frontend "node_modules"))) {
  Push-Location $Frontend
  npm.cmd install
  Pop-Location
}

$BackendPython = Join-Path $Backend ".venv\Scripts\python.exe"
Start-Process -WindowStyle Hidden -WorkingDirectory $Backend -FilePath $BackendPython -ArgumentList "-m", "uvicorn", "app.main:app", "--reload", "--port", "$BackendPort"
Start-Sleep -Seconds 2
Start-Process -WindowStyle Hidden -WorkingDirectory $Frontend -FilePath "npm.cmd" -ArgumentList "run", "dev", "--", "--port", "$FrontendPort"

Write-Host "Spandana backend:  http://localhost:$BackendPort"
Write-Host "Spandana frontend: http://localhost:$FrontendPort"
Write-Host "API docs:          http://localhost:$BackendPort/docs"
