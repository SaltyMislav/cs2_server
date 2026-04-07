#!/bin/bash
# =============================================================================
# CS2 Tournament Server - Full Installation Script
# =============================================================================
# Installs: SteamCMD, CS2 Dedicated Server, Metamod:Source,
#           CounterStrikeSharp, MatchZy (Get5 for CS2)
# Tested on: Ubuntu 22.04 / Debian 12
# Run as: non-root user with sudo access
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
CONFIG_FILE="$REPO_DIR/config.json"

if [[ ! -f "$CONFIG_FILE" ]]; then
    echo "[ERROR] config.json not found at $CONFIG_FILE"
    echo "        Copy config.example.json to config.json and fill in your values."
    exit 1
fi

# =============================================================================
# Parse config.json (requires jq)
# =============================================================================
if ! command -v jq &>/dev/null; then
    echo "[ERROR] jq is required to parse config.json. Install it: sudo apt-get install jq"
    exit 1
fi

STEAMCMD_DIR=$(jq -r '.install.steamcmdDir // empty' "$CONFIG_FILE")
STEAMCMD_DIR="${STEAMCMD_DIR:-$HOME/steamcmd}"

SERVER_DIR=$(jq -r '.server.dir // empty' "$CONFIG_FILE")
SERVER_DIR="${SERVER_DIR:-$HOME/cs2-server}"

METAMOD_VERSION=$(jq -r '.install.metamodVersion // "2.0"' "$CONFIG_FILE")
METAMOD_BUILD=$(jq -r '.install.metamodBuild // "1390"' "$CONFIG_FILE")
METAMOD_URL="https://mms.alliedmods.net/mmsdrop/${METAMOD_VERSION}/mmsource-${METAMOD_VERSION}.0-git${METAMOD_BUILD}-linux.tar.gz"

CSS_VERSION=$(jq -r '.install.counterStrikeSharpVersion // "1.0.364"' "$CONFIG_FILE")
CSS_URL="https://github.com/roflmuffin/CounterStrikeSharp/releases/download/v${CSS_VERSION}/counterstrikesharp-with-runtime-linux-${CSS_VERSION}.zip"

MATCHZY_VERSION=$(jq -r '.install.matchzyVersion // "0.8.15"' "$CONFIG_FILE")
MATCHZY_URL="https://github.com/shobhit-pathak/MatchZy/releases/download/${MATCHZY_VERSION}/MatchZy-${MATCHZY_VERSION}.zip"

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
        curl tar gzip wget unzip jq \
        ca-certificates
elif command -v dnf &>/dev/null; then
    info "Installing required packages (dnf)..."
    sudo dnf install -y \
        glibc.i686 libstdc++.i686 \
        curl tar gzip wget unzip jq \
        ca-certificates
else
    warn "Unknown package manager. Ensure lib32gcc, curl, tar, unzip, and jq are installed."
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
# CounterStrikeSharp (CS2 plugin runtime)
# =============================================================================
info "Installing CounterStrikeSharp ${CSS_VERSION}..."
cd "$CSGO_DIR"

curl -sSL "$CSS_URL" -o /tmp/counterstrikesharp.zip
unzip -o /tmp/counterstrikesharp.zip -d "$CSGO_DIR"
rm /tmp/counterstrikesharp.zip

# =============================================================================
# MatchZy (Get5 replacement for CS2)
# =============================================================================
info "Installing MatchZy v${MATCHZY_VERSION}..."
cd "$CSGO_DIR"

curl -sSL "$MATCHZY_URL" -o /tmp/matchzy.zip
unzip -o /tmp/matchzy.zip -d "$CSGO_DIR"
rm /tmp/matchzy.zip

# =============================================================================
# Deploy Configs
# =============================================================================
info "Deploying tournament configs..."

# Copy cfg/
if [[ -d "$REPO_DIR/cfg" ]]; then
    cp -r "$REPO_DIR/cfg/"* "$CSGO_DIR/cfg/"
fi

# Copy get5/ match configs
if [[ -d "$REPO_DIR/get5" ]]; then
    mkdir -p "$CSGO_DIR/get5"
    cp -r "$REPO_DIR/get5/"* "$CSGO_DIR/get5/"
fi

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
echo "  Installed plugins:"
echo "    - Metamod:Source ${METAMOD_VERSION} (build ${METAMOD_BUILD})"
echo "    - CounterStrikeSharp ${CSS_VERSION}"
echo "    - MatchZy v${MATCHZY_VERSION}"
echo ""
echo "  Next steps:"
echo "  1. Edit config.json with your server settings (passwords, ports, etc.)"
echo "  2. Launch the dashboard: cd dashboard && npm start"
echo "  3. Start the server from the Servers tab"
echo "  4. Connect RCON and load a match"
echo ""
