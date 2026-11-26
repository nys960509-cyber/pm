$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")
docker compose up --build -d --wait
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$port = if ($env:PM_PORT) { $env:PM_PORT } else { "8000" }
Write-Output "Project Management MVP is running at http://localhost:$port"
