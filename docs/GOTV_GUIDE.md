# GOTV Guide

Setting up and managing GOTV for tournament broadcasting.

## What is GOTV?

GOTV (Game Observer TV) allows spectators to watch matches with a configurable delay. It's used for:
- Live tournament broadcasts
- Anti-ghosting (90-second delay prevents stream sniping)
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

This setup runs 2 servers with independent GOTV:

| | Game Port | GOTV Port |
|---|---|---|
| Server 1 | 27015 | **27020** |
| Server 2 | 27025 | **27030** |

## Connecting to GOTV

### Spectators
```
connect <server_ip>:27020    // Server 1 GOTV
connect <server_ip>:27030    // Server 2 GOTV
```

### With Password (if `tv_password` is set)
```
password "gotv_password"
connect <server_ip>:27020
```

### Localhost (same machine)
```
connect 127.0.0.1:27020      // Server 1 GOTV
connect 127.0.0.1:27030      // Server 2 GOTV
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

## Auto-Recording

With `tv_autorecord 1`, GOTV automatically records demos for every match. When using get5, demos are saved with structured names:
```
demos/{MATCHID}_map{N}_{TEAM1}_vs_{TEAM2}_{DATE}_{TIME}.dem
```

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

## Relay Network (Large Tournaments)

For events with 1000+ viewers, use GOTV relay servers to distribute the load:

### Architecture
```
Game Server 1 (27015)
    └── GOTV Master (27020, tv_maxclients 10)
            ├── Relay 1 (27020, tv_maxclients 500)
            ├── Relay 2 (27020, tv_maxclients 500)
            └── Relay 3 (27020, tv_maxclients 500)

Game Server 2 (27025)
    └── GOTV Master (27030, tv_maxclients 10)
            └── Relay 4 (27020, tv_maxclients 500)
```

### Setting Up a Relay
On the relay server:
```
tv_relay <master_ip>:27020
tv_relaypassword "<password>"     // If master has tv_relaypassword set
tv_maxclients 500
tv_port 27020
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

Ensure GOTV ports are open:

```powershell
# Run as Administrator
netsh advfirewall firewall add rule name="CS2 GOTV 1" dir=in action=allow protocol=UDP localport=27020
netsh advfirewall firewall add rule name="CS2 GOTV 2" dir=in action=allow protocol=UDP localport=27030
```

## Troubleshooting

**Spectators can't connect**: Ensure GOTV ports (27020/27030 UDP) are open in Windows Firewall. Verify `tv_enable 1` is set. Check with `tv_status` via RCON.

**Black screen / no video**: Check `tv_transmitall 1`. May need `tv_snapshotrate 128`. Both are set by default in `gotv.cfg`.

**High delay**: `tv_delay` is in seconds. Default is 90. Minimum is 10 for online (set 0 only for trusted LAN).

**Recording not starting**: Check `tv_autorecord 1`. Verify the `demos/` directory exists. The dashboard **Demos** page shows whether recordings exist.

**GOTV lag/stuttering**: Reduce `tv_maxclients` or set up relay servers. Check server CPU usage on the dashboard **Servers** page.

**Wrong GOTV port**: Server 1 uses 27020, Server 2 uses 27030. Make sure spectators connect to the correct port for the match they want to watch.
