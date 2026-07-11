# Quick Start Guide

Get a CS2 tournament server running with the admin dashboard.

## Prerequisites

- **Windows 10/11** (primary) or Linux (Ubuntu 22.04+)
- **50GB+ free disk space** (CS2 server is ~35GB)
- **Ports open**: configured in `config.json` (UDP) for game and GOTV
- **Node.js 18+** - [Download here](https://nodejs.org/) — only needed when running the dashboard from source; the installer/portable exe bundles everything

## Fastest Path (Windows — installer)

If you just want a working tournament server, you don't need this repo at all:

1. Download `CS2 Tournament Dashboard Setup <version>.exe` (or the portable exe) from the [releases page](https://github.com/SaltyMislav/cs2_server/releases/latest) and run it. The build is unsigned, so SmartScreen may warn on first launch — click **More info → Run anyway**.
2. On first launch the **Setup Wizard** creates your config (server directory, auto-generated RCON passwords, port checks, admin SteamID) and offers to install CS2 + all plugins with live progress.
3. Your data (config, match configs, team library) lives in `%APPDATA%\cs2-tournament-dashboard\`. Installed builds auto-update from GitHub Releases; the portable exe has a manual update check on the **Setup** page.

Then skip ahead to [Step 5: Start a Server](#step-5-start-a-server). The steps below are for running from source.

## Step 1: Clone the Repository

```bash
git clone https://github.com/SaltyMislav/cs2_server.git
cd cs2_server
```

## Step 2: Create Your Config

> **Easiest path (Windows):** skip straight to Step 4 and launch the dashboard. On first
> run it opens a **Setup Wizard** that creates `config.json` for you — server directory,
> auto-generated RCON passwords, ports with availability checks, and your admin SteamID
> (paste your profile URL) — then offers to install CS2 + plugins with live progress.
> Steps 2 and 3 below are the manual alternative.

```bash
# Windows
copy config.example.json config.json

# Linux
cp config.example.json config.json
```

Edit `config.json` and fill in:
- `server.dir` — path to your CS2 server installation (e.g., `C:\\Users\\you\\cs2-server`)
- `instances.1.rconPassword` / `instances.2.rconPassword` — RCON passwords
- `instances.1.svPassword` / `instances.2.svPassword` — server join passwords (empty = public)
- `instances.1.hostname` / `instances.2.hostname` — display names
- `admins` — your SteamID64 (find it at [steamid.io](https://steamid.io))
- Ports, max players, default map, etc. as needed

> **Important:** `config.json` is gitignored and will never be committed. It contains your passwords and settings.

## Step 3: Install CS2 Server + Plugins

### Windows — from the dashboard (recommended)

Skip ahead to Step 4, launch the dashboard, open the **Setup** page, and click
**Full Install**. Everything (SteamCMD, CS2, Metamod, CounterStrikeSharp, MatchZy,
configs) installs with live progress in the dashboard — no admin PowerShell needed.
The same page has **Install / Update CS2** for later game updates (it re-patches
`gameinfo.gi` automatically).

### Windows — command line
```powershell
.\scripts\install.ps1
```

### Linux
```bash
bash scripts/install.sh
```

This installs SteamCMD, CS2 dedicated server (~35GB), Metamod:Source, CounterStrikeSharp, and MatchZy. First run takes 15-30 minutes. All paths and plugin versions are read from `config.json`.

## Step 4: Install and Launch the Dashboard

```bash
cd dashboard
npm install
npm start
```

The Electron dashboard will open. On first launch:

1. Go to **Settings** to verify your config was loaded correctly
2. Adjust any settings as needed and click **Save Settings**
3. Open the **Setup** page — it runs environment health checks (server path, Metamod entry in `gameinfo.gi`, plugins, ports, firewall) with one-click fixes for common problems

> **Note:** The dashboard reads and writes `config.json` directly — saving in Settings updates the file, so the dashboard, scripts, and server always agree.

## Step 5: Start a Server

### From the Dashboard (recommended)
1. Go to **Servers** page
2. Click **Start** on Server 1

### From the command line
```powershell
# Windows - Server 1
.\scripts\start_server.ps1 -Instance 1

# Windows - Server 2
.\scripts\start_server.ps1 -Instance 2

# Windows - Custom map
.\scripts\start_server.ps1 -Instance 1 -Map de_inferno

# Linux (set instance via env var)
CS2_INSTANCE=1 bash scripts/start_server.sh
CS2_INSTANCE=2 bash scripts/start_server.sh
```

All ports, passwords, and hostnames are read from `config.json`.

## Step 6: Load a Match

### From the Dashboard (recommended)
1. Go to **Matches** > **Create New** tab
2. Set match ID (e.g., `playoffs_match1`)
3. Select format (Bo1 / Bo3 / Bo5)
4. Enter team names, player SteamID64s, and coach (optional)
5. Select maps for the pool
6. Click **Save & Load on Server 1**

### From RCON (dashboard or in-game)
1. Go to **RCON** page, select **Server 1** tab, click **Connect**
2. Type: `matchzy_loadmatch get5/match_bo3.json`

### From the command line
```
rcon_password "your_password"
rcon matchzy_loadmatch get5/match_bo3.json
```

## Step 7: Play

### What happens during a match:
1. **Warmup** - Players join and type `!ready` (all 5 players + coach must ready up)
2. **Map Veto** - Teams ban/pick maps through in-game menu
3. **Knife Round** - Winner types `!stay` or `!swap` to pick starting side
4. **Match Live** - Competitive play begins (MR12, 1:55 rounds, 40s bomb)
5. **Half Time** - Teams switch sides automatically after 12 rounds
6. **Overtime** - If tied 12-12, MR3 with $16K start money (repeats until winner)
7. **Match End** - Stats saved, demo saved

### Connect as a player:
```
connect <server_ip>:<port>        // Use ports from your config.json
```

### Watch via GOTV:
```
connect <server_ip>:<tvPort>      // Use TV ports from your config.json
```

## Running Multiple Servers Simultaneously

This setup supports running any number of independent matches at the same time. Ports for each instance are configured in `config.json` under `instances`; click **＋ Add Server** on the dashboard's Servers or Settings page to add more (each gets non-colliding default ports).

From the dashboard:
1. **Servers** page > click **Start All** (or Start on individual servers)
2. Load different matches on each server from the **Matches** page
3. Monitor them from **Scoreboard** (switch between server tabs)

The dashboard RCON console, log viewer, and demo browser all have tabs to switch between servers.

## Admins

Admin roles are configured in `config.json` under `admins`. The `admins_simple.ini` file is auto-generated when the server starts via the dashboard.

Three roles are pre-configured in the template:
- **Head Admin** (`z` flag, immunity 99) — full root access
- **Match Admin** (`bcdghi` flags, immunity 50) — kick, ban, change map, exec configs
- **Observer** (`g` flag, immunity 10) — change map only (camera operators)

Fill in the `steamId` field for each role with the appropriate SteamID64.

## Moving to Another Machine

The **Settings** page has a **Data & Backup** section:

- **Export Config** bundles `config.json` and your team library into a single file
- **Import Config** loads that bundle on another machine (adjust `server.dir` and ports afterwards if the new machine differs)
- **Open Data Folder** opens the data directory — `%APPDATA%\cs2-tournament-dashboard\` for installed builds, the repo folder for source runs

## Troubleshooting

> **Start with the dashboard's Setup page** — it checks all of the below automatically and has one-click fixes for the common ones (missing `config.json`, Metamod entry stripped from `gameinfo.gi` by a CS2 update, firewall rule).

**config.json not found**: Copy `config.example.json` to `config.json` and fill in your values.

**Dashboard won't start**: Make sure Node.js 18+ is installed. Run `node --version` to check. Run `npm install` in the `dashboard/` directory.

**Server won't start from dashboard**: Check that `server.dir` is set correctly in `config.json`. The path should point to the folder containing `game/bin/win64/cs2.exe`.

**RCON won't connect**: Verify the RCON password in `config.json` or dashboard Settings matches what was set for that server instance. Make sure the server is running first.

**Server won't start (port in use)**: Another process is using the configured port. Check with `netstat -ano | findstr <port>` on Windows.

**MatchZy not loading**: Verify Metamod is in `gameinfo.gi`. Connect to RCON and run `meta list`.

**Players can't connect**: Ensure `svPassword` matches what players enter. Check Windows Firewall allows CS2 through. Verify SteamIDs in the match config are in SteamID64 format.

**GOTV not working**: Verify `tv_enable 1` is set and TV ports (UDP) are open in your firewall.

See [MATCH_OPERATIONS.md](MATCH_OPERATIONS.md) for advanced usage.
