#!/bin/bash
# =============================================================================
# CS2 Tournament Server - Full Installation Script
# =============================================================================
# Installs: SteamCMD, CS2 Dedicated Server, Metamod:Source, SourceMod, get5
# Tested on: Ubuntu 22.04 / Debian 12
# Run as: non-root user with sudo access
# =============================================================================

set -euo pipefail

# =============================================================================
# Configuration - Update these versions as needed
# =============================================================================
STEAMCMD_DIR="${STEAMCMD_DIR:-$HOME/steamcmd}"
SERVER_DIR="${CS2_SERVER_DIR:-$HOME/cs2-server}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Plugin versions - check for updates before tournament
METAMOD_VERSION="2.0"
METAMOD_BUILD="1313"
METAMOD_URL="https://mms.alliedmods.net/mmsdrop/${METAMOD_VERSION}/mmsource-${METAMOD_VERSION}.0-git${METAMOD_BUILD}-linux.tar.gz"

SOURCEMOD_VERSION="1.12"
SOURCEMOD_BUILD="7187"
SOURCEMOD_URL="https://sm.alliedmods.net/smdrop/${SOURCEMOD_VERSION}/sourcemod-${SOURCEMOD_VERSION}.0-git${SOURCEMOD_BUILD}-linux.tar.gz"

GET5_VERSION="0.15.0"
GET5_URL="https://github.com/splewis/get5/releases/download/v${GET5_VERSION}/get5-v${GET5_VERSION}.tar.gz"

# =============================================================================
# Colors
# =============================================================================
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

info()  { echo -e "${GREEN}[INFO]${NC} $1"; }
warn()  { echo -e "${YELLOW}[WARN]${NC} $1"; }
error() { echo -e "${RED}[ERROR]${NC} $1"; exit 1; }

# =============================================================================
# Prerequisites
# =============================================================================
info "Checking prerequisites..."

if [[ $EUID -eq 0 ]]; then
    error "Do not run as root. Run as a regular user with sudo access."
fi

# Install required packages
if command -v apt-get &>/dev/null; then
    info "Installing required packages (apt)..."
    sudo dpkg --add-architecture i386
    sudo apt-get update -qq
    sudo apt-get install -y -qq \
        lib32gcc-s1 lib32stdc++6 \
        curl tar gzip wget \
        ca-certificates
elif command -v dnf &>/dev/null; then
    info "Installing required packages (dnf)..."
    sudo dnf install -y \
        glibc.i686 libstdc++.i686 \
        curl tar gzip wget \
        ca-certificates
else
    warn "Unknown package manager. Ensure lib32gcc, curl, and tar are installed."
fi

# =============================================================================
# SteamCMD
# =============================================================================
if [[ ! -f "$STEAMCMD_DIR/steamcmd.sh" ]]; then
    info "Installing SteamCMD to $STEAMCMD_DIR..."
    mkdir -p "$STEAMCMD_DIR"
    cd "$STEAMCMD_DIR"
    curl -sSL "https://steamcdn-a.akamaihd.net/client/installer/steamcmd_linux.tar.gz" | tar xz
else
    info "SteamCMD already installed at $STEAMCMD_DIR"
fi

# =============================================================================
# CS2 Dedicated Server
# =============================================================================
info "Installing/updating CS2 Dedicated Server to $SERVER_DIR..."
info "This may take a while on first install (~35GB)..."

"$STEAMCMD_DIR/steamcmd.sh" \
    +force_install_dir "$SERVER_DIR" \
    +login anonymous \
    +app_update 730 validate \
    +quit

if [[ ! -d "$SERVER_DIR/game/csgo" ]]; then
    error "CS2 installation failed - game/csgo directory not found"
fi

info "CS2 Dedicated Server installed successfully."

# =============================================================================
# Metamod:Source
# =============================================================================
CSGO_DIR="$SERVER_DIR/game/csgo"

info "Installing Metamod:Source ${METAMOD_VERSION}..."
cd "$CSGO_DIR"

curl -sSL "$METAMOD_URL" -o /tmp/metamod.tar.gz
tar xzf /tmp/metamod.tar.gz
rm /tmp/metamod.tar.gz

# Add Metamod to gameinfo.gi if not already present
GAMEINFO="$CSGO_DIR/gameinfo.gi"
if [[ -f "$GAMEINFO" ]]; then
    if ! grep -q "metamod" "$GAMEINFO"; then
        info "Adding Metamod to gameinfo.gi..."
        # Insert Metamod entry after the first SearchPaths { line
        sed -i '/SearchPaths/,/{/ {
            /^[[:space:]]*{/ a\
\t\t\tGame\tcsgo/addons/metamod
        }' "$GAMEINFO"
        info "Metamod added to gameinfo.gi"
    else
        info "Metamod already in gameinfo.gi"
    fi
else
    warn "gameinfo.gi not found. You may need to add Metamod manually."
fi

# =============================================================================
# SourceMod
# =============================================================================
info "Installing SourceMod ${SOURCEMOD_VERSION}..."
cd "$CSGO_DIR"

curl -sSL "$SOURCEMOD_URL" -o /tmp/sourcemod.tar.gz
tar xzf /tmp/sourcemod.tar.gz
rm /tmp/sourcemod.tar.gz

# =============================================================================
# Get5
# =============================================================================
info "Installing get5 v${GET5_VERSION}..."
cd "$CSGO_DIR"

curl -sSL "$GET5_URL" -o /tmp/get5.tar.gz
tar xzf /tmp/get5.tar.gz
rm /tmp/get5.tar.gz

# =============================================================================
# Deploy Configs
# =============================================================================
info "Deploying tournament configs..."
bash "$REPO_DIR/scripts/deploy_config.sh"

# =============================================================================
# Create Required Directories
# =============================================================================
mkdir -p "$CSGO_DIR/demos"
mkdir -p "$CSGO_DIR/logs"

# =============================================================================
# Summary
# =============================================================================
echo ""
echo "============================================"
info "Installation complete!"
echo "============================================"
echo ""
echo "  Server directory: $SERVER_DIR"
echo "  SteamCMD:         $STEAMCMD_DIR"
echo ""
echo "  Next steps:"
echo "  1. Edit cfg/server.cfg - set hostname and rcon_password"
echo "  2. Edit addons/sourcemod/configs/admins_simple.ini - add your SteamID"
echo "  3. Start the server: bash scripts/start_server.sh"
echo "  4. Load a match: rcon get5_loadmatch get5/match_bo3.json"
echo ""
echo "  See docs/QUICK_START.md for detailed instructions."
echo ""
