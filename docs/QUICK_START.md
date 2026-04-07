# Quick Start Guide

Get a CS2 tournament server running with the admin dashboard.

## Prerequisites

- **Windows 10/11** (primary) or Linux (Ubuntu 22.04+)
- **Node.js 18+** - [Download here](https://nodejs.org/) (required for the dashboard)
- **50GB+ free disk space** (CS2 server is ~35GB)
- **Ports open**: 27015, 27020, 27025, 27030 (UDP) for both game and GOTV

## Step 1: Clone the Repository

```bash
git clone <your-repo-url> cs2-tournament
cd cs2-tournament
```

## Step 2: Install CS2 Server + Plugins

### Windows (PowerShell as Administrator)
```powershell
.\scripts\install.ps1
```

You can customize the install path:
```powershell
.\scripts\install.ps1 -ServerDir "D:\cs2-server"
```

### Linux
```bash
bash scripts/install.sh
```

Custom path:
```bash
CS2_SERVER_DIR=/opt/cs2 bash scripts/install.sh
```

This installs SteamCMD, CS2 dedicated server (~35GB), Metamod:Source, SourceMod, and get5. First run takes 15-30 minutes.

## Step 3: Add Yourself as Admin

Edit `addons/sourcemod/configs/admins_simple.ini`:
```
"76561198XXXXXXXXX" "99:z"    // Your SteamID64 - find it at steamid.io
```

Redeploy configs to server:
```powershell
# Windows
.\scripts\deploy_config.ps1

# Linux
bash scripts/deploy_config.sh
```

## Step 4: Install and Launch the Dashboard

```bash
cd dashboard
npm install
npm start
```

The Electron dashboard will open. On first launch:

1. Go to **Settings** (bottom of sidebar)
2. Set **CS2 Server Directory** to where you installed CS2 (e.g., `C:\Users\you\cs2-server`)
3. Set per-server settings for **Server 1** and **Server 2**:
   - **Hostname** - Display name in the server browser
   - **Server Password** - Leave empty for public, or set for private matches
   - **RCON Password** - Remote console password for each instance
   - **Ports** - Game and GOTV ports (defaults: 27015/27020 and 27025/27030)
4. Click **Save Settings**

> **Note:** `cfg/server.cfg` contains shared settings (rates, security, game rules). Per-instance settings like hostname, RCON password, and server password are configured in the dashboard and passed as launch arguments, so each server can have its own identity.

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

# Linux
bash scripts/start_server.sh
```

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
2. Type: `get5_loadmatch get5/match_bo3.json`

### From the command line
```
rcon_password "your_password"
rcon get5_loadmatch get5/match_bo3.json
```

## Step 7: Play

### What happens during a match:
1. **Warmup** - Players join and type `!ready` (all 5 players + coach must ready up)
2. **Map Veto** - Teams ban/pick maps through in-game menu (Bo3: ban-ban-pick-pick-ban-ban-decider)
3. **Knife Round** - Winner types `!stay` or `!swap` to pick starting side
4. **Match Live** - Competitive play begins (MR12, 1:55 rounds, 40s bomb)
5. **Half Time** - Teams switch sides automatically after 12 rounds
6. **Overtime** - If tied 12-12, MR3 with $16K start money (repeats until winner)
7. **Match End** - Stats saved to `logs/`, demo saved to `demos/`

### Connect as a player:
```
connect 127.0.0.1:27015    // Server 1
connect 127.0.0.1:27025    // Server 2
```

### Watch via GOTV:
```
connect 127.0.0.1:27020    // Server 1 GOTV (90s delay)
connect 127.0.0.1:27030    // Server 2 GOTV (90s delay)
```

## Running 2 Servers Simultaneously

This setup supports running 2 independent matches at the same time:

| | Server 1 | Server 2 |
|---|---|---|
| Game port | 27015 | 27025 |
| GOTV port | 27020 | 27030 |

From the dashboard:
1. **Servers** page > click **Start Both**
2. Load different matches on each server from the **Matches** page
3. Monitor both from **Scoreboard** (switch tabs between Server 1 and Server 2)

The dashboard RCON console, log viewer, and demo browser all have tabs to switch between servers.

## Troubleshooting

**Dashboard won't start**: Make sure Node.js 18+ is installed. Run `node --version` to check. Run `npm install` in the `dashboard/` directory.

**Server won't start from dashboard**: Check that the CS2 Server Directory is set correctly in Settings. The path should point to the folder containing `game/bin/win64/cs2.exe`.

**RCON won't connect**: Verify the RCON password in the dashboard Settings matches what was set for that server instance. Make sure the server is running first. The server needs a few seconds to start up before RCON is available.

**Server won't start (port in use)**: Another process is using port 27015 or 27025. Check with `netstat -ano | findstr 27015` on Windows.

**get5 not loading**: Verify Metamod is in `gameinfo.gi`. Connect to RCON and run `meta list` - you should see SourceMod listed.

**Players can't connect**: Ensure `sv_password` matches what players enter. Check Windows Firewall allows CS2 through. Verify SteamIDs in the match config are in SteamID64 format.

**GOTV not working**: Verify `tv_enable 1` is set and ports 27020/27030 (UDP) are open in your firewall.

**Match not loading**: Check that the JSON config is valid. Common issues: trailing commas, wrong SteamID format, `num_maps` doesn't match the format.

See [MATCH_OPERATIONS.md](MATCH_OPERATIONS.md) for advanced usage.
