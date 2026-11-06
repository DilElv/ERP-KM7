$ErrorActionPreference = 'Stop'

# n8n 1.104 memerlukan Node 20.19–24.x. Pakai Node 24 dari nvm khusus untuk
# proses n8n, tanpa mengganti Node global yang masih dipakai ERP/proyek lain.
$node24 = Join-Path $env:APPDATA 'nvm\v24.13.1'
if (-not (Test-Path (Join-Path $node24 'node.exe'))) {
  throw 'Node 24.13.1 tidak ditemukan di nvm. Install dengan: nvm install 24.13.1'
}
$env:Path = "$node24;$env:Path"

# Semua data n8n (akun owner, credential Google, database SQLite, workflow)
# berada di `n8n/data`, terpisah dari ERP dan tidak di-commit.
$env:N8N_USER_FOLDER = Join-Path $PSScriptRoot 'data'
$env:N8N_HOST = 'localhost'
$env:N8N_PORT = '5678'
$env:N8N_PROTOCOL = 'http'
$env:N8N_EDITOR_BASE_URL = 'http://localhost:5678'
$env:N8N_DIAGNOSTICS_ENABLED = 'false'
$env:N8N_PERSONALIZATION_ENABLED = 'false'

$binary = Join-Path $PSScriptRoot 'node_modules\.bin\n8n.cmd'
if (-not (Test-Path $binary)) {
  throw 'n8n belum terpasang. Jalankan: npm install (dari folder n8n).'
}

Write-Host 'n8n lokal: http://localhost:5678' -ForegroundColor Cyan
Write-Host 'Tekan Ctrl+C untuk menghentikan n8n.' -ForegroundColor Yellow
& $binary start
