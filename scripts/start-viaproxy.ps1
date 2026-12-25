# Starts the local ViaProxy instance with fixed, reviewed settings.
# This script is for manual operator use only. Minecraft chat cannot invoke it.

$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$proxyDir = Join-Path $projectRoot 'runtime\viaproxy'
$jarPath = Join-Path $proxyDir 'ViaProxy-3.5.1.jar'
$expectedSha256 = 'D2E5A69BEA90E3B5D9E1C8BE182070F9AF22B008D1BA2DDAE998BD3961BE660C'

if (-not (Get-Command java -ErrorAction SilentlyContinue)) {
    Write-Error 'Java was not found on PATH. Install 64-bit Java 17 or newer, then retry.'
}

if (-not (Test-Path $jarPath)) {
    Write-Error "ViaProxy jar not found at $jarPath. Download ViaProxy 3.5.1 from the official GitHub release and place it there."
}

$actualSha256 = (Get-FileHash -Algorithm SHA256 -Path $jarPath).Hash
if ($actualSha256 -ne $expectedSha256) {
    Write-Error "ViaProxy jar checksum mismatch. Expected $expectedSha256 but found $actualSha256."
}

Write-Host '[INFO] Starting ViaProxy on 127.0.0.1:25568'
Write-Host '[INFO] Backend Paper server: 127.0.0.1:25565 (26.2)'
Write-Host '[INFO] Frontend online mode is disabled. Keep this proxy on loopback only.'

Set-Location $proxyDir

# CLI names verified against ViaProxy 3.5.1 source (ViaProxyConfig / ViaProxyCLIConfig).
java -jar $jarPath cli `
    --bind-address '127.0.0.1:25568' `
    --frontend-online-mode false `
    --backend-address '127.0.0.1:25565' `
    --backend-version '26.2' `
    --auth-method account `
    --minecraft-account-index 0 `
    --chat-signing true `
    --wildcard-domain-handling none
