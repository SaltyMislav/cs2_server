# CS2 Tournament Server

[![Latest Release](https://img.shields.io/github/v/release/SaltyMislav/cs2_server)](https://github.com/SaltyMislav/cs2_server/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Professional Counter-Strike 2 dedicated server configuration for competitive tournaments. Features an **Electron admin dashboard**, **multi-server support** (run any number of matches simultaneously), and **Windows-first** setup with Linux support. Uses [MatchZy](https://github.com/shobhit-pathak/MatchZy) (get5 for CS2) for match management with ESL/BLAST/PGL standard settings.

## Features

- **Admin Dashboard** - Electron desktop app to manage everything from a GUI
- **Dashboard Installer** - Install/update CS2 + plugins from the Setup page with live progress
- **Health Checks** - Environment validation with one-click fixes (gameinfo.gi repair, firewall rule)
- **Team Library** - Save teams once, build matches with two clicks
- **Multi-Server Instances** - Run any number of independent servers from a single CS2 installation; add or remove servers from the dashboard
- **Match Formats** - Bo1, Bo3, Bo5, and Wingman (2v2)
- **Knife Round** - Side selection with `!stay` / `!swap` voting
- **Map Veto** - Automated veto system via MatchZy
- **Map Pool** - Auto-follows CS2's Active Duty pool as Valve rotates it, or set a custom list (workshop maps supported)
- **Match Builder** - Create match configs from the dashboard UI (no JSON editing)
- **Match-Day Orchestration** - Generate a whole round of matches from the team library (manual/seeded/round-robin), queue them per server, batch-start the round, auto-advance between series
- **Live Scoreboard** - Real-time scores pushed straight from match events (RCON polling as fallback), with team check-in chips (expected roster vs connected)
- **Match History** - Every series recorded round by round: scores, round strip, veto sequence, pauses, CSV export
- **RCON Console** - Send commands to any server from the dashboard
- **Pause System** - Tactical timeouts (count/length set by the Match Rules card) + admin technical pauses
- **Crash Watchdog** - Crashed servers are detected within 15s; one-click (or automatic) restart, match reload, and round-backup restore
- **Round Replay** - Every round is backed up automatically; replay any past round of any match from the dashboard
- **Demo Recording** - MatchZy records matches with structured naming; browse/manage from dashboard
- **Log Viewer** - Real-time server log tailing in the dashboard
- **Player Stats** - Full per-map/series stats from match events: ADR, HS%, KAST, first duels, trades, multi-kills, clutches, HLTV-1.0 rating, cross-match player records, CSV export
- **Overtime** - MR3 with $16,000 start money
- **Practice Mode** - Grenade trajectories, infinite ammo, respawn
- **GOTV** - Configurable delay, spectator slots, auto-record
- **Coach Support** - Dedicated coach slots per team
- **Webhook Support** - Match events wired automatically on load; forward to Discord (formatted embeds) or any external API
- **Production Panel** - Copy player/GOTV connect strings, set GOTV delay per server
- **System Monitoring** - CPU/memory usage per server instance
- **Centralized Config** - All settings in a single `config.json` (gitignored)

## Quick Start (Windows — installer)

Grab `CS2 Tournament Dashboard Setup <version>.exe` (or the portable exe) from the [releases page](https://github.com/SaltyMislav/cs2_server/releases/latest) and run it — no git, Node.js, or npm needed. The dashboard's Setup page then installs SteamCMD, the CS2 server, and all plugins for you, and the setup wizard walks through passwords, ports, and admins. Installed builds check for updates automatically on launch and offer a one-click restart to update.

> The build is unsigned, so Windows SmartScreen may warn on first launch — click **More info → Run anyway**. Your settings live in `%APPDATA%\cs2-tournament-dashboard\` (`config.json`, match configs, teams).

## Quick Start (Windows — from source)

```powershell
# 1. Clone the repo
git clone https://github.com/SaltyMislav/cs2_server.git
cd cs2_server

# 2. Create your config
copy config.example.json config.json
# Edit config.json — set server directory, passwords, ports, admin Steam IDs

# 3. Install CS2 server + plugins (run PowerShell as Administrator)
.\scripts\install.ps1

# 4. Launch the dashboard
cd dashboard
npm install
npm start

# 5. In the dashboard:
#    - Go to Settings to verify your config
#    - Go to Servers, click Start on Server 1
#    - Go to Matches, create a match config, click "Save & Load on Server 1"
```

See [docs/QUICK_START.md](docs/QUICK_START.md) for detailed setup instructions.

## Building a Release

To produce the shareable Windows installer + portable exe yourself:

```powershell
cd dashboard
npm install
npm run dist     # or `npm run pack` for a quick unpackaged test build in dist/win-unpacked
```

Output lands in `dashboard/dist/`: an NSIS installer (`... Setup <version>.exe`) and a standalone portable exe. The build bundles `cfg/`, `addons/`, and `config.example.json` as read-only defaults; user data (config.json, get5 match configs, teams) is created in `%APPDATA%\cs2-tournament-dashboard\` on first launch.

Releases are automated via GitHub Actions ([.github/workflows/release.yml](.github/workflows/release.yml)): bump `version` in `dashboard/package.json`, commit, then push a matching tag — the workflow builds both exes and publishes them as a GitHub Release.

```powershell
git tag v1.1.1
git push origin v1.1.1
```

## Changelog

### v2.0.0

- **Real player stats** — the Stats page now computes full stats from recorded match events (no database needed): per-map and whole-series tables with K/D/A, +/-, K/D, ADR, HS%, KAST, first kills/deaths, trade kills, multi-kills, clutches (1vX), utility damage, enemies flashed, MVPs, and HLTV-1.0 rating. Click any player for their cross-match record. CSV export included. Works for every match with live events enabled — including unfinished maps (stats as of the last completed round).
- **Input hardening** — server instance numbers are validated against the configured list everywhere they reach file paths, process control, or RCON; match filenames are whitelisted (no path traversal); demo deletion refuses anything outside the known demo folders; the event receiver now requires the per-machine shared secret on every event (anything without it gets 401), and its bind address is config-gated (`webhook.bind`, localhost by default) for future remote-server setups.

### v1.9.0

- **Map pool follows CS2's competitive pool** — the match builder and round generator now render from a configurable map pool (Settings → Map Pool). Default mode tracks the official Active Duty mapgroup automatically (read from the server's own game files when possible, otherwise from SteamDatabase's live mirror of them, with offline fallbacks), so map rotations by Valve show up without a dashboard update. Or switch to a custom list and add any maps — workshop names included.
- **Round generator** — pick teams from the library on the Matches page, choose a format and pairing mode (manual, seeded bracket, or round-robin), and one match config per pairing is generated — optionally distributed straight into server queues.
- **Match queue per server** — queue any config on any server (＋Q buttons on the Matches page, or from the generator). The Servers page shows each queue with reorder/remove controls and a Load Next button; when a series ends you get a one-click "Load next" toast, or enable auto-advance (Settings → Crash Watchdog) to load the next match unattended 20s after the series ends.
- **Start Round** — one button on the Servers page starts every server that has a queue and no match loaded, waits for each to boot, and loads its first queued match, streaming per-server progress into a console.

### v1.8.0

- **Crash watchdog** — the dashboard checks every 15 seconds that servers it started are still running. When one vanishes you get a persistent alert with a one-click **Restart & restore**: the server starts, the match that was loaded is reloaded, and the newest round backup of the crashed match is offered so play resumes where it stopped. An optional auto-restart mode (Settings → Crash Watchdog) does all of it unattended.
- **Graceful stop** — stopping a server now warns connected players, stops the GOTV recording, and asks the server to quit cleanly, only force-killing if it doesn't exit. Stopping a server that is still booting works now too (the launcher PID is tracked from the moment of spawn).
- **Match Rules card** — a managed MatchZy ruleset in Settings with ESL-style / BLAST-style / Custom presets: tactical pause count and length, knife round, roster whitelist, damage report, `!stop` command, ready count, and demo filename format. Saved to `config.json`, deployed as `cfg/MatchZy/config.cfg` + `live.cfg` on every server start, and re-exec'd live on running servers when saved.
- Fixed the Servers page status poll (netstat/tasklist every 5s) continuing to run after navigating away.

### v1.7.0

- **Match History page** — every series with live events enabled is recorded to a per-match event log and shown on the new History page: series list with map scores, a per-map round strip (CT/T colored, pause markers where they happened), the full veto sequence, links to that match's demos and round backups, and a round-by-round CSV export. In-progress matches appear alongside finished ones.
- **Typed event pipeline** — MatchZy events are now normalised by a typed dispatcher that folds them into a per-server live snapshot; the scoreboard and server cards update the moment a round ends instead of waiting for the next RCON poll.
- **Tray + single instance** — the dashboard now lives in the system tray (per-server status in the tray menu); closing the window hides it while servers, log watchers, and the event receiver keep running — only Quit actually exits. A second launch focuses the existing window instead of fighting over ports. The window also remembers its size and position.

### v1.6.0

- **Live match events, wired automatically** — loading a match now points MatchZy's event system (`matchzy_remote_log_url`) at the dashboard's local receiver and starts the receiver on demand; events also persist to `webhook-events.jsonl` and are tagged with the server they came from. Previously the receiver existed but MatchZy was never configured to send to it.
- **Discord / external forwarding** — the Webhooks page forwards selected events (series start, going live, round end, map result, series end) to any URL: Discord webhook URLs get formatted score embeds, other endpoints get raw event JSON. Includes a "Send Test Event" button.
- **Scoreboard: real rosters + team check-in** — players now come from the same SteamID64-precise source as the match builder (names with spaces no longer truncated); expected rosters from the loaded match config are shown as check-in chips with per-team ready counts and a toast when everyone is connected.
- **Production panel on server cards** — copy-paste player connect and GOTV connect strings (built from your LAN IP, ports, and password), plus GOTV delay control and `tv_status` without opening the RCON console.
- **CS2 build update detection** — the Setup page's version card now also asks Steam whether the installed CS2 server build is current (the same check behind "Your server is out of date") with a one-click update that re-patches gameinfo.gi.
- **Wizard: Play Mode step** — first-run setup now covers LAN vs Internet mode and per-server GSLT tokens, validates the webhook port, and enables live events by default.

### v1.5.0

- **Online play** — per-server GSLT tokens (`+sv_setsteamaccount`) and a LAN/Internet network-mode setting (`sv_lan`), honored by both the dashboard launcher and the start scripts. See docs/NETWORK_SETTINGS.md "Internet Play".

### v1.4.0

- **Multi-server support** — run any number of server instances from one CS2 install; add/remove servers from the dashboard, ports auto-assigned, every page renders per-instance.
- **Admins & Roles editor** — role presets (Head Admin, Match Admin, Observer, Custom) in Settings; saving regenerates all deployed admin files and live-reloads them on running servers.
- One-time config.json reset (with backup) for the new instances schema.

### v1.3.0

- **Round Replay** — new card on the Demos page lists MatchZy's automatic per-round backups grouped by match; pick any round of any past match and restore it on either server (`matchzy_loadbackup` over RCON). The server rewinds scores/economy/sides, changes map if needed, and pauses until teams `!unpause`.
- **Demo recording fixed** — `tv_autorecord` turned off in `gotv.cfg` (the engine's autorecord grabbed the GOTV recorder before MatchZy, so match demos were never saved); the dashboard now points MatchZy at `demos/server1/`/`demos/server2/` on match load, and the demo browser also scans the fallback `MatchZy/` and legacy `replays/` folders.
- **Plugin pins updated** — CounterStrikeSharp 1.0.371 (fixes the 2026-07-09 CS2 update breakage), Metamod build 1403.
- Docs: round restore/replay and demo recording guides rewritten for MatchZy (previous instructions referenced CS:GO-era get5 paths).

### v1.2.0

- **Setup page: live install progress** — CS2 installs/updates now show real download/verify progress by polling SteamCMD's appmanifest.

### v1.1.0

- **Auto-update** — NSIS installs check [GitHub Releases](https://github.com/SaltyMislav/cs2_server/releases) on launch, download new versions in the background, and offer a one-click "Restart to update". The portable exe and dev runs get a manual version check on the Setup page with a link to the releases page instead.
- **Security: HTML-escaping in the dashboard** — filenames, team/player names, hostnames, and webhook payloads are now escaped everywhere the UI renders them; row actions no longer inline data into `onclick` handlers.
- **Data & Backup (Settings page)** — "Open Data Folder" button for the `%APPDATA%` data dir, plus config export/import: bundle `config.json` + the team library into one file and import it on another machine.

### v1.0.0

- First packaged release: NSIS installer + portable exe, first-run setup wizard, in-app CS2/plugin installer, match & team management, live scoreboard, RCON console, log viewer, demo browser, webhooks.

## Quick Start (Linux)

```bash
# 1. Clone and configure
git clone https://github.com/SaltyMislav/cs2_server.git && cd cs2_server
cp config.example.json config.json
# Edit config.json — set server directory, passwords, ports, admin Steam IDs

# 2. Install (requires jq)
bash scripts/install.sh

# 3. Start server
CS2_INSTANCE=1 bash scripts/start_server.sh

# 4. Load a match via RCON
rcon matchzy_loadmatch get5/match_bo3.json
```

## Configuration

All settings live in `config.json` (gitignored — never committed). Copy `config.example.json` to get started:

```json
{
  "server": {
    "dir": "C:\\Users\\you\\cs2-server",
    "defaultMap": "de_dust2",
    "maxPlayers": 12,
    "lanMode": true,
    "tags": "tournament,competitive,matchzy"
  },
  "instances": {
    "1": { "port": 27015, "tvPort": 27020, "hostname": "...", "rconPassword": "...", "svPassword": "", "gsltToken": "" },
    "2": { "port": 27025, "tvPort": 27030, "hostname": "...", "rconPassword": "...", "svPassword": "", "gsltToken": "" }
  },
  "admins": [
    { "steamId": "76561198XXXXXXXXX", "flags": "z", "immunity": 99, "comment": "Head Admin" },
    { "steamId": "", "flags": "bcdghi", "immunity": 50, "comment": "Match Admin" },
    { "steamId": "", "flags": "g", "immunity": 10, "comment": "Observer" }
  ],
  "webhook": { "port": 27080, "enabled": false },
  "install": { "metamodVersion": "2.0", "counterStrikeSharpVersion": "1.0.364", "matchzyVersion": "0.8.15" }
}
```

Ports, passwords, hostnames, admin Steam IDs, plugin versions — everything is in this one file. The dashboard, scripts, and server all read from it.

For internet (non-LAN) play, set `server.lanMode` to `false` (or switch Network Mode to *Internet* in the dashboard's Settings page) and give each instance a free GSLT token — see [docs/NETWORK_SETTINGS.md](docs/NETWORK_SETTINGS.md#internet-play-online-hosting).

## Server Instances

This setup runs **2 independent servers** from a single CS2 installation. Ports and hostnames are configured in `config.json`:

All servers share `cfg/server.cfg` for base settings (rates, security, game rules) but have independent hostnames, ports, RCON passwords, and server passwords. Each server can host its own match at the same time. Add or remove servers from the dashboard's Servers or Settings page — each new one gets its own `instances` entry in `config.json` with non-colliding default ports.

## Directory Structure

```
cs2_server/
├── config.json             Your settings (gitignored)
├── config.example.json     Template for config.json
│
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
├── get5/                   Match configs (gitignored, created via dashboard)
│
├── addons/                 Plugin configs
│   ├── sourcemod/get5/     MatchZy plugin settings
│   └── sourcemod/configs/  Admin whitelist (auto-generated from config.json)
│
├── scripts/                Installation and management
│   ├── install.ps1 / .sh   Full server install
│   └── start_server.ps1 / .sh   Launch server instance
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
| **Setup** | Health checks with one-click fixes, CS2/plugin installer, update check |
| **Settings** | Server paths, ports, hostnames, passwords, config export/import |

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
- Ports open: configured in `config.json` (UDP)

### Linux (Alternative)
- Ubuntu 22.04+ / Debian 12+
- 50GB+ free disk space
- `jq` installed (for parsing config.json)
- Ports open: configured in `config.json` (UDP)

### Hardware (for running 2 instances)
- 4+ CPU cores
- 8GB+ RAM
- SSD recommended

## Contributing

Issues and pull requests are welcome. If something doesn't work on your setup, [open an issue](https://github.com/SaltyMislav/cs2_server/issues) with your OS, dashboard version (shown on the Setup page), and the relevant log output.

## License

MIT License - see [LICENSE](LICENSE)

## Credits

- [MatchZy](https://github.com/shobhit-pathak/MatchZy) - Match management plugin (get5 for CS2)
- [CounterStrikeSharp](https://github.com/roflmuffin/CounterStrikeSharp) - CS2 plugin runtime
- [Metamod:Source](https://www.metamodsource.net/) - Plugin loader
- [Electron](https://www.electronjs.org/) - Desktop app framework
- [Valve](https://www.counter-strike.net/) - Counter-Strike 2
