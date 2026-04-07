# CS2 Tournament Server

Professional Counter-Strike 2 dedicated server configuration for competitive tournaments. Features an **Electron admin dashboard**, **dual-server support** (run 2 matches simultaneously), and **Windows-first** setup with Linux support. Uses [get5](https://github.com/splewis/get5) for match management with ESL/BLAST/PGL standard settings.

## Features

- **Admin Dashboard** - Electron desktop app to manage everything from a GUI
- **Dual Server Instances** - Run 2 independent servers from a single CS2 installation
- **Match Formats** - Bo1, Bo3, Bo5, and Wingman (2v2)
- **Knife Round** - Side selection with `!stay` / `!swap` voting
- **Map Veto** - Automated veto system via get5
- **Match Builder** - Create match configs from the dashboard UI (no JSON editing)
- **Live Scoreboard** - Real-time scores via RCON polling and webhook events
- **RCON Console** - Send commands to either server from the dashboard
- **Pause System** - Tactical timeouts (4 per team, 30s) + admin technical pauses
- **Round Backups** - Automatic backups with restore capability
- **Demo Recording** - Auto-record with structured naming, browse/manage from dashboard
- **Log Viewer** - Real-time server log tailing in the dashboard
- **Player Stats** - View per-player K/D/A/ADR from completed matches
- **Overtime** - MR3 with $16,000 start money
- **Practice Mode** - Grenade trajectories, infinite ammo, respawn
- **GOTV** - 90-second delay, 128 spectator slots, auto-record
- **Coach Support** - Dedicated coach slots per team
- **Webhook Support** - Built-in local receiver + external API forwarding
- **System Monitoring** - CPU/memory usage per server instance

## Quick Start (Windows)

```powershell
# 1. Clone the repo
git clone <your-repo-url> cs2-tournament
cd cs2-tournament

# 2. Install CS2 server + plugins (run PowerShell as Administrator)
.\scripts\install.ps1

# 3. Add yourself as admin
#    Edit addons\sourcemod\configs\admins_simple.ini - add your SteamID

# 4. Launch the dashboard
cd dashboard
npm install
npm start

# 5. In the dashboard:
#    - Go to Settings, set your CS2 server path
#    - Set hostname, server password, and RCON password for each server instance
#    - Go to Servers, click Start on Server 1
#    - Go to Matches, create a match config, click "Save & Load on Server 1"
```

See [docs/QUICK_START.md](docs/QUICK_START.md) for detailed setup instructions.

## Quick Start (Linux)

```bash
# 1. Clone and install
git clone <your-repo-url> cs2-tournament && cd cs2-tournament
bash scripts/install.sh

# 2. Configure, then start
bash scripts/start_server.sh

# 3. Load a match via RCON
rcon get5_loadmatch get5/match_bo3.json
```

## Server Instances

This setup runs **2 independent servers** from a single CS2 installation:

| | Server 1 | Server 2 |
|---|---|---|
| Game Port | 27015 | 27025 |
| GOTV Port | 27020 | 27030 |
| Connect | `connect 127.0.0.1:27015` | `connect 127.0.0.1:27025` |
| GOTV | `connect 127.0.0.1:27020` | `connect 127.0.0.1:27030` |

Both servers share `cfg/server.cfg` for base settings (rates, security, game rules) but have independent hostnames, RCON passwords, and server passwords configured in the dashboard. You can host 2 matches at the same time.

## Directory Structure

```
cs2_server/
├── dashboard/              Electron admin dashboard
│   ├── main.js             Main process (IPC handlers, services)
│   ├── lib/                Backend services (RCON, server mgmt, webhooks)
│   └── src/                Frontend (HTML/CSS/JS pages)
│
├── cfg/                    Server config files (.cfg)
│   ├── server.cfg          Base server settings (exec'd on start)
│   ├── gamemode_competitive.cfg  Tournament competitive ruleset
│   ├── warmup.cfg          Warmup phase settings
│   ├── knife.cfg           Knife round settings
│   ├── live.cfg            Match-live transition
│   ├── live_wingman.cfg    Wingman (2v2) live settings
│   ├── overtime.cfg        Overtime rules
│   ├── practice.cfg        Practice/scrim mode
│   └── gotv.cfg            GOTV broadcast settings
│
├── get5/                   Match config templates (.json)
│   ├── match_bo1.json      Best of 1 template
│   ├── match_bo3.json      Best of 3 template
│   ├── match_bo5.json      Best of 5 template
│   ├── match_wingman_bo1.json  Wingman template
│   └── example_teams.json  Team structure reference
│
├── addons/                 Plugin configs
│   ├── sourcemod/get5/     get5 plugin settings
│   └── sourcemod/configs/  Admin whitelist, SourceMod core
│
├── scripts/                Installation and management
│   ├── install.ps1 / .sh   Full server install
│   ├── deploy_config.ps1 / .sh  Deploy configs to server
│   ├── start_server.ps1 / .sh   Launch server instance
│   └── update.ps1 / .sh    Update server + plugins
│
└── docs/                   Documentation
```

## Tournament Settings

| Setting | Value | Standard |
|---------|-------|----------|
| Round time | 1:55 | ESL/BLAST/PGL |
| Freeze time | 20s | ESL/BLAST/PGL |
| Bomb timer | 40s | ESL/BLAST/PGL |
| Max rounds | MR12 (24 total) | Universal |
| Overtime | MR3, $16,000 | Universal |
| Tactical timeouts | 4 per team, 30s | ESL |
| GOTV delay | 90s | Anti-ghosting |
| Coach slots | 1 per team | Universal |

## Dashboard Pages

| Page | Description |
|------|-------------|
| **Servers** | Start/stop instances, view status, CPU/memory monitoring |
| **RCON** | Terminal-style console with command history and quick commands |
| **Matches** | Create configs from UI, list/load/delete match files |
| **Scoreboard** | Live scores, series status, webhook event feed |
| **Stats** | Browse and view player statistics from past matches |
| **Logs** | Real-time server log viewer with auto-scroll |
| **Demos** | Browse, manage, and delete recorded demo files |
| **Webhooks** | Configure local receiver and external webhook forwarding |
| **Settings** | Server paths, ports, hostnames, passwords, RCON |

## Documentation

- [Quick Start Guide](docs/QUICK_START.md) - Full setup walkthrough
- [Match Operations](docs/MATCH_OPERATIONS.md) - Running tournament matches
- [Admin Commands](docs/ADMIN_COMMANDS.md) - Command reference card
- [Network Settings](docs/NETWORK_SETTINGS.md) - Rate tuning guide
- [GOTV Guide](docs/GOTV_GUIDE.md) - Spectator broadcasting

## Requirements

### Windows (Primary)
- Windows 10/11
- 50GB+ free disk space
- [Node.js](https://nodejs.org/) 18+ (for dashboard)
- Ports open: 27015, 27020, 27025, 27030 (UDP)

### Linux (Alternative)
- Ubuntu 22.04+ / Debian 12+
- 50GB+ free disk space
- Ports open: 27015, 27020 (UDP)

### Hardware (for running 2 instances)
- 4+ CPU cores
- 8GB+ RAM
- SSD recommended

## License

MIT License - see [LICENSE](LICENSE)

## Credits

- [get5](https://github.com/splewis/get5) - Match management plugin
- [SourceMod](https://www.sourcemod.net/) - Scripting platform
- [Metamod:Source](https://www.metamodsource.net/) - Plugin loader
- [Electron](https://www.electronjs.org/) - Desktop app framework
- [Valve](https://www.counter-strike.net/) - Counter-Strike 2
