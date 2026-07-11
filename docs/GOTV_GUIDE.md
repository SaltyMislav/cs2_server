# GOTV Guide

Setting up and managing GOTV for tournament broadcasting.

## What is GOTV?

GOTV (Game Observer TV) allows spectators to watch matches with a configurable delay. It's used for:
- Live tournament broadcasts
- Anti-ghosting (delay prevents stream sniping)
- Demo recording for later review
- Relay networks for large audiences

## Default Configuration

Configured in `cfg/gotv.cfg` (auto-loaded by `server.cfg`):

| Setting | Value | Purpose |
|---------|-------|---------|
| `tv_enable` | 1 | GOTV enabled |
| `tv_delay` | 90 | 90-second delay (anti-ghosting) |
| `tv_maxclients` | 128 | Max spectator connections |
| `tv_autorecord` | 1 | Auto-record all matches |
| `tv_snapshotrate` | 128 | Full-quality snapshots |
| `tv_transmitall` | 1 | Transmit all player data |

## GOTV Ports

GOTV ports are configured per instance in `config.json` under `instances.X.tvPort`.

## Connecting to GOTV

### Spectators
```
connect <server_ip>:<tvPort>        // Use TV port from config.json
```

### With Password (if `tv_password` is set)
```
password "gotv_password"
connect <server_ip>:<tvPort>
```

## Delay Configuration

The delay prevents spectators from relaying live information to players.

| Scenario | Recommended Delay |
|----------|-------------------|
| Online tournament | 90-120 seconds |
| LAN tournament (no phones) | 10-30 seconds |
| LAN with crowd | 90 seconds |
| Practice/scrim | 0-10 seconds |

Change delay via RCON (dashboard or console):
```
rcon tv_delay 120
```

## Match Recording

MatchZy starts and stops the recording itself (`tv_record` when the match goes
live, `tv_stoprecord` when the map ends). Demos are saved with structured names:
```
demos/serverN/{TIME}_{MATCH_ID}_{MAP}_{TEAM1}_vs_{TEAM2}.dem
```

> **Keep `tv_autorecord 0`** (the default in `cfg/gotv.cfg`). With autorecord
> on, the engine grabs the GOTV recorder at map start (dumping demos into
> `replays/`), MatchZy's `tv_record` then fails, and no match demo is saved.

### Browsing Demos
- **Dashboard:** Go to **Demos** page, select the server tab, browse/delete files
- **Dashboard:** Click **Open Folder** to open the demos directory in Explorer
- **File system:** `<server_dir>/game/csgo/demos/`

### Manual Recording
Via RCON (dashboard or console):
```
rcon tv_record my_demo_name    // Start recording
rcon tv_stoprecord             // Stop recording
```

## Camera Operators

GOTV supports a dedicated cameraman who controls what spectators see:

1. Set `tv_allow_camera_man 1` (default: enabled in `gotv.cfg`)
2. The cameraman connects to GOTV normally
3. Admin assigns cameraman rights via SourceMod
4. Cameraman can freely observe - their view is broadcast to all GOTV clients

Camera operators should be configured in `config.json` under `admins` with the Observer role (`g` flag).

## Relay Network (Large Tournaments)

For events with 1000+ viewers, use GOTV relay servers to distribute the load:

### Setting Up a Relay
On the relay server:
```
tv_relay <master_ip>:<tvPort>
tv_relaypassword "<password>"     // If master has tv_relaypassword set
tv_maxclients 500
```

### Master Server Settings (for relay)
On the main game server, limit direct connections and set a relay password:
```
tv_maxclients 10                  // Only relays connect here
tv_relaypassword "relay_secret"   // Password for relay authentication
```

## Monitoring GOTV

### From Dashboard
RCON page > quick command **tv_status**

### From RCON
```
rcon tv_status          // GOTV status (enabled, delay, clients)
rcon tv_clients         // List connected spectators
```

## Windows Firewall

> **Easiest:** the dashboard's **Setup** page includes a firewall health check with a one-click fix that adds the rules for your configured ports.

Ensure GOTV ports are open. Use the TV ports from your `config.json`:

```powershell
# Run as Administrator — replace <tvPort> with your config.json values
netsh advfirewall firewall add rule name="CS2 GOTV 1" dir=in action=allow protocol=UDP localport=<tvPort>
netsh advfirewall firewall add rule name="CS2 GOTV 2" dir=in action=allow protocol=UDP localport=<tvPort>
```

## Troubleshooting

**Spectators can't connect**: Ensure GOTV ports (UDP) are open in Windows Firewall. Verify `tv_enable 1` is set. Check with `tv_status` via RCON.

**Black screen / no video**: Check `tv_transmitall 1`. May need `tv_snapshotrate 128`. Both are set by default in `gotv.cfg`.

**High delay**: `tv_delay` is in seconds. Default is 90. Minimum is 10 for online (set 0 only for trusted LAN).

**Recording not starting**: Make sure `tv_autorecord` is **0** (it steals the recorder from MatchZy) and `matchzy_demo_recording_enabled` is `true` in `cfg/MatchZy/config.cfg`. Recording only starts when a match goes **live** (not in warmup/practice). The dashboard **Demos** page shows whether recordings exist.

**GOTV lag/stuttering**: Reduce `tv_maxclients` or set up relay servers. Check server CPU usage on the dashboard **Servers** page.
