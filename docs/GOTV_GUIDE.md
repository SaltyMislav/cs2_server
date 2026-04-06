# GOTV Guide

Setting up and managing GOTV for tournament broadcasting.

## What is GOTV?

GOTV (Game Observer TV) allows spectators to watch matches with a configurable delay. It's used for:
- Live tournament broadcasts
- Anti-ghosting (90-second delay prevents stream sniping)
- Demo recording for later review
- Relay networks for large audiences

## Default Configuration

Configured in `cfg/gotv.cfg` (loaded by `server.cfg`):

| Setting | Value | Purpose |
|---------|-------|---------|
| `tv_enable` | 1 | GOTV enabled |
| `tv_delay` | 90 | 90-second delay (anti-ghosting) |
| `tv_maxclients` | 128 | Max spectator connections |
| `tv_autorecord` | 1 | Auto-record all matches |
| `tv_snapshotrate` | 128 | Full-quality snapshots |
| `tv_transmitall` | 1 | Transmit all player data |

## Connecting to GOTV

### Spectators
```
connect <server_ip>:27020
```
GOTV uses a separate port (default: 27020) from the game server (27015).

### With a password (if tv_password is set)
```
password "gotv_password"
connect <server_ip>:27020
```

## Delay Configuration

The delay prevents spectators from relaying live information to players.

| Scenario | Recommended Delay |
|----------|-------------------|
| Online tournament | 90-120 seconds |
| LAN tournament (no phones) | 10-30 seconds |
| LAN with crowd | 90 seconds |
| Practice/scrim | 0-10 seconds |

Change delay via RCON:
```
rcon tv_delay 120
```

## Auto-Recording

With `tv_autorecord 1`, GOTV automatically records demos for every match. When using get5, demos are saved with structured names:
```
demos/{MATCHID}_map{N}_{TEAM1}_vs_{TEAM2}_{DATE}_{TIME}.dem
```

### Manual Recording
```
rcon tv_record my_demo_name        // Start recording
rcon tv_stoprecord                 // Stop recording
```

## Camera Operators

GOTV supports a dedicated cameraman who controls what spectators see:

1. Set `tv_allow_camera_man 1` (default: enabled)
2. The cameraman connects to GOTV normally
3. Admin assigns cameraman rights via SourceMod
4. Cameraman can freely observe - their view is broadcast to all GOTV clients

## Relay Network (Large Tournaments)

For events with 1000+ viewers, use GOTV relay servers to distribute the load:

### Architecture
```
Game Server (27015)
    └── GOTV Master (27020, tv_maxclients 10)
            ├── Relay 1 (27020, tv_maxclients 500)
            ├── Relay 2 (27020, tv_maxclients 500)
            └── Relay 3 (27020, tv_maxclients 500)
```

### Setting up a relay
On the relay server:
```
tv_relay <master_ip>:27020
tv_relaypassword "<password>"     // If master has tv_relaypassword set
tv_maxclients 500
tv_port 27020
```

### Master server settings (for relay)
On the main game server, limit direct connections and set a relay password:
```
tv_maxclients 10                  // Only relays connect here
tv_relaypassword "relay_secret"   // Password for relay authentication
```

## Monitoring GOTV

```
rcon tv_status          // GOTV status (enabled, delay, clients)
rcon tv_clients         // List connected spectators
```

## Troubleshooting

**Spectators can't connect**: Ensure port 27020/UDP is open in firewall. Verify `tv_enable 1`.

**Black screen / no video**: Check `tv_transmitall 1`. May need `tv_snapshotrate 128`.

**High delay**: `tv_delay` is in seconds. Minimum is 10 for online (set 0 only for trusted LAN).

**Recording not starting**: Check `tv_autorecord 1`. Verify the `demos/` directory exists and is writable.

**GOTV lag/stuttering**: Reduce `tv_maxclients` or set up relay servers. Check server CPU usage.
