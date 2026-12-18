param(
  [string]$SiteUrl = "",
  [switch]$Rotate
)
$ErrorActionPreference = 'Stop'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "Node.js 18+ is required. Install Node.js LTS first."
}
$nodeArgs = @((Join-Path $PSScriptRoot 'encrypt.mjs'))
if ($SiteUrl) { $nodeArgs += $SiteUrl }
if ($Rotate) { $nodeArgs += '--rotate' }
& node @nodeArgs
if ($LASTEXITCODE -ne 0) { throw "Encryption failed (exit $LASTEXITCODE)." }
