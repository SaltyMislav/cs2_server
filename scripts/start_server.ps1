# =============================================================================
# Start CS2 Dedicated Server Instance
# =============================================================================
# Usage: .\start_server.ps1 -Instance 1        (port 27015, GOTV 27020)
#        .\start_server.ps1 -Instance 2        (port 27025, GOTV 27030)
#        .\start_server.ps1 -Instance 1 -Map de_inferno
# =============================================================================

param(
    [ValidateSet(1, 2)]
    [int]$Instance = 1,
    [string]$Map = "de_dust2",
    [string]$ServerDir = $(if ($env:CS2_SERVER_DIR) { $env:CS2_SERVER_DIR } else { "$env:USERPROFILE\cs2-server" }),
    [int]$MaxPlayers = 12
)

$ErrorActionPreference = "Stop"

# Instance port mapping
$ports = @{
    1 = @{ Game = 27015; TV = 27020 }
    2 = @{ Game = 27025; TV = 27030 }
}

$gamePort = $ports[$Instance].Game
$tvPort = $ports[$Instance].TV

$cs2Exe = Join-Path $ServerDir "game\bin\win64\cs2.exe"
if (-not (Test-Path $cs2Exe)) {
    Write-Host "[ERROR] CS2 binary not found at $cs2Exe" -ForegroundColor Red
    Write-Host "        Run scripts\install.ps1 first." -ForegroundColor Red
    exit 1
}

Write-Host "============================================" -ForegroundColor Cyan
Write-Host "  Starting CS2 Tournament Server" -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host "  Instance:    $Instance"
Write-Host "  Server dir:  $ServerDir"
Write-Host "  Map:         $Map"
Write-Host "  Game port:   $gamePort"
Write-Host "  GOTV port:   $tvPort"
Write-Host "  Max players: $MaxPlayers"
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""

$arguments = @(
    "-dedicated"
    "-console"
    "-usercon"
    "-port", $gamePort
    "-maxplayers", $MaxPlayers
    "+game_type", "0"
    "+game_mode", "1"
    "+map", $Map
    "+exec", "server.cfg"
    "+tv_port", $tvPort
    "+tv_enable", "1"
)

Start-Process -FilePath $cs2Exe -ArgumentList $arguments -WorkingDirectory $ServerDir

Write-Host "[INFO] Server instance $Instance started on port $gamePort (GOTV: $tvPort)" -ForegroundColor Green
Write-Host ""
Write-Host "  Connect: connect 127.0.0.1:$gamePort"
Write-Host "  GOTV:    connect 127.0.0.1:$tvPort"
Write-Host ""
