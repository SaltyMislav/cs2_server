# =============================================================================
# Start CS2 Dedicated Server Instance
# =============================================================================
# Usage: .\start_server.ps1 -Instance 1
#        .\start_server.ps1 -Instance 2
#        .\start_server.ps1 -Instance 1 -Map de_inferno
# =============================================================================

param(
    [ValidateRange(1, 99)]
    [int]$Instance = 1,
    [string]$Map = ""
)

$ErrorActionPreference = "Stop"

# Load config.json
$ScriptDir = Split-Path -Parent $PSScriptRoot
if (-not $ScriptDir) { $ScriptDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path) }
$ConfigPath = Join-Path $ScriptDir "config.json"

if (-not (Test-Path $ConfigPath)) {
    Write-Host "[ERROR] config.json not found at $ConfigPath" -ForegroundColor Red
    Write-Host "        Copy config.example.json to config.json and fill in your values." -ForegroundColor Red
    exit 1
}

$Config = Get-Content $ConfigPath -Raw | ConvertFrom-Json

# Read values from config
$ServerDir = if ($Config.server.dir) { $Config.server.dir } else { "$env:USERPROFILE\cs2-server" }
$MaxPlayers = if ($Config.server.maxPlayers) { $Config.server.maxPlayers } else { 12 }
if (-not $Map) { $Map = if ($Config.server.defaultMap) { $Config.server.defaultMap } else { "de_dust2" } }

$InstConfig = $Config.instances."$Instance"
if (-not $InstConfig) {
    Write-Host "[WARN] Instance $Instance not found in config.json — using default ports." -ForegroundColor Yellow
}
# Defaults step by 10 per instance: 27015/27020, 27025/27030, 27035/27040, ...
$gamePort = if ($InstConfig.port) { $InstConfig.port } else { 27015 + ($Instance - 1) * 10 }
$tvPort = if ($InstConfig.tvPort) { $InstConfig.tvPort } else { 27020 + ($Instance - 1) * 10 }
$Hostname = if ($InstConfig.hostname) { $InstConfig.hostname } else { "CS2 Tournament Server $Instance" }
$RconPassword = if ($InstConfig.rconPassword) { $InstConfig.rconPassword } else { "" }
$SvPassword = if ($InstConfig.svPassword) { $InstConfig.svPassword } else { "" }
$GsltToken = if ($InstConfig.gsltToken) { $InstConfig.gsltToken } else { "" }
# sv_lan defaults to 1 (LAN); set server.lanMode to false in config.json for internet play
$LanMode = if ($null -ne $Config.server.lanMode) { [bool]$Config.server.lanMode } else { $true }
# Gamemode from config.json — 0/1 = Competitive 5v5, 0/2 = Wingman. Matches
# the dashboard launcher; previously hardcoded, so the script path could
# never start a Wingman server regardless of config.
$GameType = if ($null -ne $Config.server.gameType) { $Config.server.gameType } else { 0 }
$GameMode = if ($null -ne $Config.server.gameMode) { $Config.server.gameMode } else { 1 }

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
    "+game_type", "$GameType"
    "+game_mode", "$GameMode"
    "+map", $Map
    "+exec", "server.cfg"
    "+tv_port", $tvPort
    "+tv_enable", "1"
    "+hostname", "`"$Hostname`""
    "+sv_lan", $(if ($LanMode) { "1" } else { "0" })
)

if ($RconPassword) { $arguments += @("+rcon_password", $RconPassword) }
if ($SvPassword) { $arguments += @("+sv_password", $SvPassword) }
if ($GsltToken) { $arguments += @("+sv_setsteamaccount", $GsltToken) }

Start-Process -FilePath $cs2Exe -ArgumentList $arguments -WorkingDirectory $ServerDir

Write-Host "[INFO] Server instance $Instance started on port $gamePort (GOTV: $tvPort)" -ForegroundColor Green
Write-Host ""
Write-Host "  Connect: connect 127.0.0.1:$gamePort"
Write-Host "  GOTV:    connect 127.0.0.1:$tvPort"
Write-Host ""
