# =============================================================================
# CS2 Tournament Server - Windows Installation Script
# =============================================================================
# Installs: SteamCMD, CS2 Dedicated Server, Metamod:Source, SourceMod, get5
# Run as: Administrator (right-click PowerShell -> Run as Administrator)
# =============================================================================

param(
    [string]$SteamCmdDir = "$env:USERPROFILE\steamcmd",
    [string]$ServerDir = "$env:USERPROFILE\cs2-server"
)

$ErrorActionPreference = "Stop"

# =============================================================================
# Plugin Versions - Update before tournament
# =============================================================================
$MetamodVersion = "2.0"
$MetamodBuild = "1313"
$MetamodUrl = "https://mms.alliedmods.net/mmsdrop/$MetamodVersion/mmsource-$MetamodVersion.0-git$MetamodBuild-windows.zip"

$SourcemodVersion = "1.12"
$SourcemodBuild = "7187"
$SourcemodUrl = "https://sm.alliedmods.net/smdrop/$SourcemodVersion/sourcemod-$SourcemodVersion.0-git$SourcemodBuild-windows.zip"

$Get5Version = "0.15.0"
$Get5Url = "https://github.com/splewis/get5/releases/download/v$Get5Version/get5-v$Get5Version.zip"

$RepoDir = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
if (-not $RepoDir) { $RepoDir = Split-Path -Parent $PSScriptRoot }

# =============================================================================
# Helper Functions
# =============================================================================
function Write-Info { param($Message) Write-Host "[INFO] $Message" -ForegroundColor Green }
function Write-Warn { param($Message) Write-Host "[WARN] $Message" -ForegroundColor Yellow }
function Write-Err  { param($Message) Write-Host "[ERROR] $Message" -ForegroundColor Red; exit 1 }

# =============================================================================
# SteamCMD
# =============================================================================
if (-not (Test-Path "$SteamCmdDir\steamcmd.exe")) {
    Write-Info "Installing SteamCMD to $SteamCmdDir..."
    New-Item -ItemType Directory -Force -Path $SteamCmdDir | Out-Null
    $steamcmdZip = "$env:TEMP\steamcmd.zip"
    Invoke-WebRequest -Uri "https://steamcdn-a.akamaihd.net/client/installer/steamcmd.zip" -OutFile $steamcmdZip
    Expand-Archive -Path $steamcmdZip -DestinationPath $SteamCmdDir -Force
    Remove-Item $steamcmdZip
    Write-Info "SteamCMD installed."
} else {
    Write-Info "SteamCMD already installed at $SteamCmdDir"
}

# =============================================================================
# CS2 Dedicated Server
# =============================================================================
Write-Info "Installing/updating CS2 Dedicated Server to $ServerDir..."
Write-Info "This may take a while on first install (~35GB)..."

& "$SteamCmdDir\steamcmd.exe" `
    +force_install_dir "$ServerDir" `
    +login anonymous `
    +app_update 730 validate `
    +quit

$csgoDir = Join-Path $ServerDir "game\csgo"
if (-not (Test-Path $csgoDir)) {
    Write-Err "CS2 installation failed - game\csgo directory not found"
}

Write-Info "CS2 Dedicated Server installed."

# =============================================================================
# Metamod:Source
# =============================================================================
Write-Info "Installing Metamod:Source $MetamodVersion..."
$metamodZip = "$env:TEMP\metamod.zip"
Invoke-WebRequest -Uri $MetamodUrl -OutFile $metamodZip
Expand-Archive -Path $metamodZip -DestinationPath $csgoDir -Force
Remove-Item $metamodZip

# Add Metamod to gameinfo.gi
$gameinfo = Join-Path $csgoDir "gameinfo.gi"
if (Test-Path $gameinfo) {
    $content = Get-Content $gameinfo -Raw
    if ($content -notmatch "metamod") {
        Write-Info "Adding Metamod to gameinfo.gi..."
        $content = $content -replace "(SearchPaths\s*\{)", "`$1`n`t`t`tGame`tcsgo/addons/metamod"
        Set-Content -Path $gameinfo -Value $content
        Write-Info "Metamod added to gameinfo.gi"
    } else {
        Write-Info "Metamod already in gameinfo.gi"
    }
} else {
    Write-Warn "gameinfo.gi not found. Add Metamod manually after first server run."
}

# =============================================================================
# SourceMod
# =============================================================================
Write-Info "Installing SourceMod $SourcemodVersion..."
$smZip = "$env:TEMP\sourcemod.zip"
Invoke-WebRequest -Uri $SourcemodUrl -OutFile $smZip
Expand-Archive -Path $smZip -DestinationPath $csgoDir -Force
Remove-Item $smZip

# =============================================================================
# Get5
# =============================================================================
Write-Info "Installing get5 v$Get5Version..."
$get5Zip = "$env:TEMP\get5.zip"
Invoke-WebRequest -Uri $Get5Url -OutFile $get5Zip
Expand-Archive -Path $get5Zip -DestinationPath $csgoDir -Force
Remove-Item $get5Zip

# =============================================================================
# Deploy Configs
# =============================================================================
Write-Info "Deploying tournament configs..."
& "$PSScriptRoot\deploy_config.ps1" -ServerDir $ServerDir

# =============================================================================
# Create Required Directories
# =============================================================================
New-Item -ItemType Directory -Force -Path "$csgoDir\demos\server1" | Out-Null
New-Item -ItemType Directory -Force -Path "$csgoDir\demos\server2" | Out-Null
New-Item -ItemType Directory -Force -Path "$csgoDir\logs\server1" | Out-Null
New-Item -ItemType Directory -Force -Path "$csgoDir\logs\server2" | Out-Null

# =============================================================================
# Summary
# =============================================================================
Write-Host ""
Write-Host "============================================" -ForegroundColor Cyan
Write-Info "Installation complete!"
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Server directory: $ServerDir"
Write-Host "  SteamCMD:         $SteamCmdDir"
Write-Host ""
Write-Host "  Next steps:"
Write-Host "  1. Edit cfg\server.cfg - set hostname and rcon_password"
Write-Host "  2. Edit addons\sourcemod\configs\admins_simple.ini - add your SteamID"
Write-Host "  3. Launch the dashboard: cd dashboard && npm start"
Write-Host "  4. Or start manually: .\scripts\start_server.ps1 -Instance 1"
Write-Host ""
