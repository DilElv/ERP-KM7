# Project-local FigCraft MCP launcher for OpenCode.
#
# Override FIGCRAFT_CLI if another FigCraft CLI version should be used. The
# headless server is intentionally confined: it may read design/public assets
# and may only write generated files below design/figcraft.

$ErrorActionPreference = 'Stop'

$workspace = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$designRoot = Join-Path $workspace 'design'
$publicRoot = Join-Path $workspace 'erp-web\public'
$outputRoot = Join-Path $designRoot 'figcraft'

New-Item -ItemType Directory -Force -Path $outputRoot | Out-Null

$candidates = @(
  @(
    $env:FIGCRAFT_CLI,
    (Join-Path $env:LOCALAPPDATA 'FigCraft\0.16.0\figcraft-0.16.0-windows-x64-portable\figcraft-cli.exe')
  ) | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Leaf) }
)

if ($candidates.Count -eq 0) {
  throw 'FigCraft CLI tidak ditemukan. Install FigCraft portable atau atur environment FIGCRAFT_CLI ke path figcraft-cli.exe.'
}

$figcraftCli = $candidates[0]

& $figcraftCli mcp `
  --no-system-fonts `
  --automation-read-root $designRoot `
  --automation-read-root $publicRoot `
  --automation-write-root $outputRoot

exit $LASTEXITCODE
