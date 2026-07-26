#!/bin/bash
# =============================================================================
# Start CS2 Dedicated Server
# =============================================================================
# Usage: bash scripts/start_server.sh [map]
# Reads all settings from config.json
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

# Parse config.json (requires jq)
if ! command -v jq &>/dev/null; then
    echo "[ERROR] jq is required to parse config.json. Install it: sudo apt-get install jq"
    exit 1
fi

SERVER_DIR=$(jq -r '.server.dir // empty' "$CONFIG_FILE")
SERVER_DIR="${SERVER_DIR:-$HOME/cs2-server}"

DEFAULT_MAP=$(jq -r '.server.defaultMap // "de_dust2"' "$CONFIG_FILE")
MAP="${1:-$DEFAULT_MAP}"

MAX_PLAYERS=$(jq -r '.server.maxPlayers // 12' "$CONFIG_FILE")

INSTANCE="${CS2_INSTANCE:-1}"
if ! [[ "$INSTANCE" =~ ^[0-9]+$ ]]; then
    echo "[ERROR] CS2_INSTANCE must be a number (got: $INSTANCE)"
    exit 1
fi
# Defaults step by 10 per instance (27015/27020, 27025/27030, ...) matching
# start_server.ps1 — a fixed fallback made every instance collide on 27015.
PORT=$(jq -r ".instances.\"$INSTANCE\".port // $((27015 + (INSTANCE - 1) * 10))" "$CONFIG_FILE")
TV_PORT=$(jq -r ".instances.\"$INSTANCE\".tvPort // $((27020 + (INSTANCE - 1) * 10))" "$CONFIG_FILE")
# Not HOSTNAME — that would clobber bash's own variable for the machine name
SERVER_HOSTNAME=$(jq -r ".instances.\"$INSTANCE\".hostname // \"CS2 Tournament Server $INSTANCE\"" "$CONFIG_FILE")
RCON_PASSWORD=$(jq -r ".instances.\"$INSTANCE\".rconPassword // empty" "$CONFIG_FILE")
SV_PASSWORD=$(jq -r ".instances.\"$INSTANCE\".svPassword // empty" "$CONFIG_FILE")
GSLT_TOKEN=$(jq -r ".instances.\"$INSTANCE\".gsltToken // empty" "$CONFIG_FILE")

# sv_lan defaults to 1 (LAN); set server.lanMode to false in config.json for internet play
LAN_MODE=$(jq -r '.server.lanMode // true' "$CONFIG_FILE")
SV_LAN=1
if [[ "$LAN_MODE" == "false" ]]; then SV_LAN=0; fi

# Gamemode from config.json — 0/1 = Competitive 5v5, 0/2 = Wingman. Matches
# the dashboard launcher; previously hardcoded, so the script path could
# never start a Wingman server regardless of config.
GAME_TYPE=$(jq -r '.server.gameType // 0' "$CONFIG_FILE")
GAME_MODE=$(jq -r '.server.gameMode // 1' "$CONFIG_FILE")

# Verify server exists
if [[ ! -f "$SERVER_DIR/game/bin/linuxsteamrt64/cs2" ]]; then
    echo "[ERROR] CS2 server binary not found at $SERVER_DIR"
    echo "        Run scripts/install.sh first."
    exit 1
fi

echo "============================================"
echo "  Starting CS2 Tournament Server"
echo "============================================"
echo "  Instance:    $INSTANCE"
echo "  Server dir:  $SERVER_DIR"
echo "  Map:         $MAP"
echo "  Port:        $PORT"
echo "  GOTV port:   $TV_PORT"
echo "  Max players: $MAX_PLAYERS"
echo "============================================"
echo ""

cd "$SERVER_DIR"

# Array, not a string: a password containing a space or glob character must
# stay one argument instead of being word-split at the call site.
EXTRA_ARGS=()
if [[ -n "$RCON_PASSWORD" ]]; then EXTRA_ARGS+=(+rcon_password "$RCON_PASSWORD"); fi
if [[ -n "$SV_PASSWORD" ]]; then EXTRA_ARGS+=(+sv_password "$SV_PASSWORD"); fi
if [[ -n "$GSLT_TOKEN" ]]; then EXTRA_ARGS+=(+sv_setsteamaccount "$GSLT_TOKEN"); fi

"$SERVER_DIR/game/bin/linuxsteamrt64/cs2" \
    -dedicated \
    -console \
    -usercon \
    -port "$PORT" \
    -maxplayers "$MAX_PLAYERS" \
    +game_type "$GAME_TYPE" \
    +game_mode "$GAME_MODE" \
    +map "$MAP" \
    +exec server.cfg \
    +tv_port "$TV_PORT" \
    +tv_enable 1 \
    +hostname "$SERVER_HOSTNAME" \
    +sv_lan "$SV_LAN" \
    ${EXTRA_ARGS[@]+"${EXTRA_ARGS[@]}"}

# =============================================================================
# All settings are read from config.json.
# Override the instance with: CS2_INSTANCE=2 bash scripts/start_server.sh
# =============================================================================
