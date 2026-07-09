# =============================================================================
# Update CS2 Server
# =============================================================================
# Updates the CS2 dedicated server, re-adds Metamod to gameinfo.gi (CS2
# updates overwrite it, which silently breaks MatchZy), and re-deploys configs.
# Paths are read from config.json; parameters override.
# =============================================================================

param(
    [string]$SteamCmdDir,
    [string]$ServerDir
)

$ErrorActionPreference = "Stop"

function Write-Info { param($Message) Write-Host "[INFO] $Message" -ForegroundColor Green }
function Write-Warn { param($Message) Write-Host "[WARN] $Message" -ForegroundColor Yellow }
function Write-Err  { param($Message) Write-Host "[ERROR] $Message" -ForegroundColor Red; exit 1 }

# Resolve paths: parameter > config.json > default (same precedence as install.ps1)
$RepoDir = Split-Path -Parent $PSScriptRoot
$ConfigPath = Join-Path $RepoDir "config.json"
$Config = if (Test-Path $ConfigPath) { Get-Content $ConfigPath -Raw | ConvertFrom-Json } else { $null }

if (-not $SteamCmdDir) {
    $SteamCmdDir = if ($Config -and $Config.install.steamcmdDir) { $Config.install.steamcmdDir } else { "$env:USERPROFILE\steamcmd" }
}
if (-not $ServerDir) {
    $ServerDir = if ($Config -and $Config.server.dir) { $Config.server.dir }
                 elseif ($env:CS2_SERVER_DIR) { $env:CS2_SERVER_DIR }
                 else { "$env:USERPROFILE\cs2-server" }
}

if (-not (Test-Path "$SteamCmdDir\steamcmd.exe")) {
    Write-Err "SteamCMD not found. Run scripts\install.ps1 first."
}

# Update CS2
Write-Info "Updating CS2 Dedicated Server at $ServerDir..."
& "$SteamCmdDir\steamcmd.exe" `
    +force_install_dir "$ServerDir" `
    +login anonymous `
    +app_update 730 validate `
    +quit

Write-Info "CS2 server updated."

# Re-add Metamod to gameinfo.gi — CS2 updates overwrite this file, and without
# the entry MatchZy silently does not load.
$gameinfo = Join-Path $ServerDir "game\csgo\gameinfo.gi"
if (Test-Path $gameinfo) {
    $content = Get-Content $gameinfo -Raw
    if ($content -notmatch "metamod") {
        Write-Info "Re-adding Metamod to gameinfo.gi (the CS2 update removed it)..."
        $content = $content -replace "(SearchPaths\s*\{)", "`$1`n`t`t`tGame`tcsgo/addons/metamod"
        Set-Content -Path $gameinfo -Value $content
        Write-Info "Metamod entry restored."
    } else {
        Write-Info "Metamod entry intact in gameinfo.gi."
    }
} else {
    Write-Warn "gameinfo.gi not found at $gameinfo — verify the server directory."
}

# Re-deploy configs
Write-Info "Re-deploying tournament configs..."
& "$PSScriptRoot\deploy_config.ps1" -ServerDir $ServerDir

Write-Host ""
Write-Info "Update complete! Restart your server(s) to apply changes."
Write-Host ""
Write-Host "  Verify everything on the dashboard's Setup page (health checks)."
Write-Host "  To update plugins (Metamod/CounterStrikeSharp/MatchZy), bump the"
Write-Host "  versions in config.json under `"install`" and re-run scripts\install.ps1."
Write-Host ""
