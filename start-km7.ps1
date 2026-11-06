# Menjalankan semua layanan KM7 dalam tiga jendela PowerShell terpisah.
# Jalankan dari folder root: .\start-km7.ps1

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot

$services = @(
  @{ Title = 'KM7 - n8n'; Folder = (Join-Path $root 'n8n'); Command = 'npm start' },
  @{ Title = 'KM7 - WhatsApp Baileys'; Folder = (Join-Path $root 'wa-gateway'); Command = 'npm start' },
  @{ Title = 'KM7 - ERP Web'; Folder = (Join-Path $root 'erp-web'); Command = 'npm run dev:fast' }
)

foreach ($service in $services) {
  if (-not (Test-Path $service.Folder)) {
    throw "Folder layanan tidak ditemukan: $($service.Folder)"
  }

  $script = "`$Host.UI.RawUI.WindowTitle = '$($service.Title)'; $($service.Command)"
  Start-Process -FilePath 'powershell.exe' -WorkingDirectory $service.Folder `
    -ArgumentList @('-NoExit', '-ExecutionPolicy', 'Bypass', '-Command', $script)
}

Write-Host 'KM7 dimulai: n8n (5678), Baileys (8787), ERP (3000).' -ForegroundColor Green
Write-Host 'Tiga jendela PowerShell terpisah dibuka agar log tiap layanan tetap terlihat.' -ForegroundColor Cyan
