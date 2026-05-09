param(
  [int]$BackendPort = 4100,
  [int]$AiPort = 9000,
  [int]$FrontendPort = 5173
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Backend = Join-Path $Root "backend-node"
$AiService = Join-Path $Root "ai-service"
$Frontend = Join-Path $Root "frontend"

if (-not (Test-Path (Join-Path $Backend ".env"))) {
  Copy-Item (Join-Path $Backend ".env.example") (Join-Path $Backend ".env")
}

if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
  throw "Node.js/npm is required. Install Node.js 20+, then run this script again."
}

if (-not (Test-Path (Join-Path $Backend "node_modules"))) {
  Push-Location $Backend
  npm.cmd install
  Pop-Location
}

if (-not (Test-Path (Join-Path $Frontend "node_modules"))) {
  Push-Location $Frontend
  npm.cmd install
  Pop-Location
}

$Python = Get-Command python -ErrorAction SilentlyContinue
if (-not $Python) {
  $Python = Get-Command py -ErrorAction SilentlyContinue
}
if ($Python) {
  try {
    if (-not (Test-Path (Join-Path $AiService ".venv"))) {
      Push-Location $AiService
      if ($Python.Name -eq "py.exe") {
        py -3.12 -m venv .venv
      } else {
        python -m venv .venv
      }
      .\.venv\Scripts\python.exe -m pip install -r requirements.txt
      Pop-Location
    }

    $AiPython = Join-Path $AiService ".venv\Scripts\python.exe"
    Start-Process -WindowStyle Hidden -WorkingDirectory $AiService -FilePath $AiPython -ArgumentList "-m", "uvicorn", "app.main:app", "--reload", "--port", "$AiPort"
    Start-Sleep -Seconds 2
  } catch {
    Write-Warning "AI service skipped. The Node backend will use its built-in local analysis fallback. $($_.Exception.Message)"
  }
} else {
  Write-Warning "Python was not found. The Node backend will use its built-in local analysis fallback."
}
$env:PORT = "$BackendPort"
Start-Process -WindowStyle Hidden -WorkingDirectory $Backend -FilePath "npm.cmd" -ArgumentList "run", "dev"
Start-Sleep -Seconds 2
$env:VITE_API_URL = "http://127.0.0.1:$BackendPort/api"
$env:VITE_SOCKET_URL = "http://127.0.0.1:$BackendPort"
Start-Process -WindowStyle Hidden -WorkingDirectory $Frontend -FilePath "npm.cmd" -ArgumentList "run", "dev", "--", "--port", "$FrontendPort"

Write-Host "Spandana AI service:       http://localhost:$AiPort"
Write-Host "Spandana Node backend:     http://localhost:$BackendPort"
Write-Host "Spandana React dashboard:  http://localhost:$FrontendPort"
Write-Host "Website speech reports:    http://localhost:$FrontendPort"
