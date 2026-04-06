#!/bin/bash
# =============================================================================
# Start CS2 Dedicated Server
# =============================================================================
# Usage: bash scripts/start_server.sh [map]
# Default map: de_dust2
# =============================================================================

set -euo pipefail

SERVER_DIR="${CS2_SERVER_DIR:-$HOME/cs2-server}"
MAP="${1:-de_dust2}"
PORT="${CS2_PORT:-27015}"
TV_PORT="${CS2_TV_PORT:-27020}"
MAX_PLAYERS="${CS2_MAX_PLAYERS:-12}"

# Verify server exists
if [[ ! -f "$SERVER_DIR/game/bin/linuxsteamrt64/cs2" ]]; then
    echo "[ERROR] CS2 server binary not found at $SERVER_DIR"
    echo "        Run scripts/install.sh first."
    exit 1
fi

echo "============================================"
echo "  Starting CS2 Tournament Server"
echo "============================================"
echo "  Server dir:  $SERVER_DIR"
echo "  Map:         $MAP"
echo "  Port:        $PORT"
echo "  GOTV port:   $TV_PORT"
echo "  Max players: $MAX_PLAYERS"
echo "============================================"
echo ""

cd "$SERVER_DIR"

"$SERVER_DIR/game/bin/linuxsteamrt64/cs2" \
    -dedicated \
    -console \
    -usercon \
    -port "$PORT" \
    -maxplayers "$MAX_PLAYERS" \
    +game_type 0 \
    +game_mode 1 \
    +map "$MAP" \
    +exec server.cfg \
    +tv_port "$TV_PORT" \
    +tv_enable 1

# =============================================================================
# Environment Variables:
#   CS2_SERVER_DIR   - Server installation path (default: ~/cs2-server)
#   CS2_PORT         - Game server port (default: 27015)
#   CS2_TV_PORT      - GOTV port (default: 27020)
#   CS2_MAX_PLAYERS  - Max player slots (default: 12)
#
# Examples:
#   bash scripts/start_server.sh                    # Default (de_dust2)
#   bash scripts/start_server.sh de_inferno         # Start on Inferno
#   CS2_PORT=27025 bash scripts/start_server.sh     # Custom port
# =============================================================================
