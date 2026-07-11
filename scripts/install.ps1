# =============================================================================
# CS2 Tournament Server - Windows Installation Script
# =============================================================================
# Installs: SteamCMD, CS2 Dedicated Server, Metamod:Source,
#           CounterStrikeSharp, MatchZy (Get5 for CS2)
# Run as: Administrator (right-click PowerShell -> Run as Administrator)
# =============================================================================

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
$SteamCmdDir = if ($Config.install.steamcmdDir) { $Config.install.steamcmdDir } else { "$env:USERPROFILE\steamcmd" }
$ServerDir = if ($Config.server.dir) { $Config.server.dir } else { "$env:USERPROFILE\cs2-server" }

# Plugin versions from config
$MetamodVersion = if ($Config.install.metamodVersion) { $Config.install.metamodVersion } else { "2.0" }
$MetamodBuild = if ($Config.install.metamodBuild) { $Config.install.metamodBuild } else { "1401" }

# Metamod:Source download URL (from GitHub releases)
$MetamodUrl = "https://github.com/alliedmodders/metamod-source/releases/download/$MetamodVersion.0.$MetamodBuild/mmsource-$MetamodVersion.0-git$MetamodBuild-windows.zip"

$CssVersion = if ($Config.install.counterStrikeSharpVersion) { $Config.install.counterStrikeSharpVersion } else { "1.0.368" }
$CssUrl = "https://github.com/roflmuffin/CounterStrikeSharp/releases/download/v$CssVersion/counterstrikesharp-with-runtime-windows-$CssVersion.zip"

$MatchZyVersion = if ($Config.install.matchzyVersion) { $Config.install.matchzyVersion } else { "0.8.15" }
$MatchZyUrl = "https://github.com/shobhit-pathak/MatchZy/releases/download/$MatchZyVersion/MatchZy-$MatchZyVersion.zip"

$RepoDir = $ScriptDir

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
# CounterStrikeSharp (CS2 plugin runtime)
# =============================================================================
Write-Info "Installing CounterStrikeSharp $CssVersion..."
$cssZip = "$env:TEMP\counterstrikesharp.zip"
Invoke-WebRequest -Uri $CssUrl -OutFile $cssZip
Expand-Archive -Path $cssZip -DestinationPath $csgoDir -Force
Remove-Item $cssZip

# =============================================================================
# MatchZy (Get5 replacement for CS2)
# =============================================================================
Write-Info "Installing MatchZy v$MatchZyVersion..."
$matchzyZip = "$env:TEMP\matchzy.zip"
Invoke-WebRequest -Uri $MatchZyUrl -OutFile $matchzyZip
Expand-Archive -Path $matchzyZip -DestinationPath $csgoDir -Force
Remove-Item $matchzyZip

# =============================================================================
# Deploy Configs
# =============================================================================
Write-Info "Deploying tournament configs..."

# Copy cfg/
$repoCfg = Join-Path $RepoDir "cfg"
$serverCfg = Join-Path $csgoDir "cfg"
if (Test-Path $repoCfg) {
    Copy-Item -Path "$repoCfg\*" -Destination $serverCfg -Recurse -Force
}

# Copy get5/ match configs
$repoGet5 = Join-Path $RepoDir "get5"
$serverGet5 = Join-Path $csgoDir "get5"
if (Test-Path $repoGet5) {
    New-Item -ItemType Directory -Force -Path $serverGet5 | Out-Null
    Copy-Item -Path "$repoGet5\*" -Destination $serverGet5 -Recurse -Force
}

# =============================================================================
# Create Required Directories
# =============================================================================
# One demos/ and logs/ folder per instance configured in config.json
$instanceIds = @("1", "2")
$configJsonPath = Join-Path $RepoDir "config.json"
if (Test-Path $configJsonPath) {
    try {
        $cfgJson = Get-Content $configJsonPath -Raw | ConvertFrom-Json
        $ids = @($cfgJson.instances.PSObject.Properties.Name)
        if ($ids.Count -gt 0) { $instanceIds = $ids }
    } catch { }
}
foreach ($id in $instanceIds) {
    New-Item -ItemType Directory -Force -Path "$csgoDir\demos\server$id" | Out-Null
    New-Item -ItemType Directory -Force -Path "$csgoDir\logs\server$id" | Out-Null
}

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
Write-Host "  Installed plugins:"
Write-Host "    - Metamod:Source $MetamodVersion (build $MetamodBuild)"
Write-Host "    - CounterStrikeSharp $CssVersion"
Write-Host "    - MatchZy v$MatchZyVersion"
Write-Host ""
Write-Host "  Next steps:"
Write-Host "  1. Edit config.json with your server settings (passwords, ports, etc.)"
Write-Host "  2. Launch the dashboard: cd dashboard && npm start"
Write-Host "  3. Start a server from the Servers tab"
Write-Host "  4. Connect RCON and load a match"
Write-Host ""
