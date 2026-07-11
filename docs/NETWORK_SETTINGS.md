# Network Settings Guide

Understanding and tuning the network configuration for optimal tournament play.

## Default Tournament Settings

Configured in `cfg/server.cfg`:

```
sv_maxrate 0              // No rate limit (client decides)
sv_minrate 128000         // Minimum 128kbps
sv_mincmdrate 128         // Minimum 128 commands/sec
sv_minupdaterate 128      // Minimum 128 updates/sec
sv_maxupdaterate 128      // Maximum 128 updates/sec
sv_maxcmdrate 128
```

## What These Settings Mean

### Rate (`sv_maxrate` / `sv_minrate`)
Controls the maximum bandwidth the server sends to each client in bytes/second.
- `0` = unlimited (recommended for tournament LAN/high-bandwidth)
- `128000` minimum ensures clients don't throttle their connection too low
- For online tournaments with bandwidth constraints, set `sv_maxrate 786432` (768kbps)

### Update Rate (`sv_minupdaterate` / `sv_maxupdaterate`)
How many times per second the server sends game state updates to clients.
- `128` = every tick (maximum fidelity, tournament standard)
- Lower values save bandwidth but reduce visual smoothness

### Command Rate (`sv_mincmdrate` / `sv_maxcmdrate`)
How many times per second clients send input commands to the server.
- `128` = every tick (maximum responsiveness)

## CS2 Sub-Tick System

CS2 uses a "sub-tick" system where the server processes player inputs between ticks. This means:
- The traditional "tickrate" concept matters less than in CS:GO
- The server still runs at 64 tick by default, but sub-tick interpolation handles inputs at sub-tick precision
- These rate settings still affect network bandwidth and update frequency

## Tuning for Your Environment

### LAN Tournament (Recommended)
```
sv_maxrate 0
sv_minrate 128000
sv_mincmdrate 128
sv_minupdaterate 128
sv_maxupdaterate 128
```
Maximum quality, bandwidth is not a concern on LAN.

### Online Tournament (Good Internet)
```
sv_maxrate 786432
sv_minrate 128000
sv_mincmdrate 128
sv_minupdaterate 128
sv_maxupdaterate 128
```
Caps bandwidth at 768kbps per client.

### Online Tournament (Mixed Connections)
```
sv_maxrate 512000
sv_minrate 64000
sv_mincmdrate 64
sv_minupdaterate 64
sv_maxupdaterate 128
```
More forgiving for players with unstable connections.

## Internet Play (Online Hosting)

By default the servers run in LAN mode (`sv_lan 1`) — only players on your local network
can join. Three things are required for players to connect over the internet:

### 1. GSLT (Game Server Login Token)

Steam requires every public dedicated server to log in with a GSLT. Without one, a server
running `sv_lan 0` cannot register with the Steam game-server network and internet clients
cannot connect.

1. Go to <https://steamcommunity.com/dev/managegameservers> (any Steam account with
   CS2 that is not limited and has no VAC ban on App 730).
2. Create one token per server instance with **App ID 730**.
3. Paste each token into the server's **GSLT Token** field on the dashboard's Settings
   page, or set `instances.<N>.gsltToken` in `config.json`.

The token is passed to the server as `+sv_setsteamaccount` on start. Tokens are free;
Steam expires unused tokens after a while, so regenerate if a server stops registering.

### 2. Switch to Internet mode

Set **Network Mode** to *Internet* on the dashboard's Settings page (or set
`server.lanMode` to `false` in `config.json`). This starts servers with `+sv_lan 0`.
The change applies the next time a server is started.

### 3. Port forwarding

Each instance needs its game port and GOTV port (both **UDP**) forwarded on your router
to the machine running the servers — e.g. with the defaults: 27015 + 27020 for server 1,
27025 + 27030 for server 2. Consult your router's manual for port-forwarding setup, and
consider a static LAN IP (or DHCP reservation) for the server machine so the forwards
don't break. Players then connect with `connect <your-public-ip>:<port>`.

Windows Firewall must also allow the traffic — see the firewall section below (the
dashboard's Setup page has a one-click fix).

Also consider the **Online Tournament** rate settings above (`sv_maxrate`) instead of the
LAN defaults when hosting over a residential connection.

## Port Configuration

Ports are configured in `config.json` under `instances`. Each server instance has:
- `port` — game traffic (UDP)
- `tvPort` — GOTV spectators (UDP)

The webhook receiver port is configured under `webhook.port` (TCP, localhost only).

### Windows Firewall

> **Easiest:** the dashboard's **Setup** page includes a firewall health check with a one-click fix that adds the rules for your configured ports.

If players can't connect, ensure CS2 is allowed through Windows Firewall. Use the ports from your `config.json`:

```powershell
# Run as Administrator — replace ports with your config.json values
netsh advfirewall firewall add rule name="CS2 Server 1" dir=in action=allow protocol=UDP localport=<port>
netsh advfirewall firewall add rule name="CS2 GOTV 1" dir=in action=allow protocol=UDP localport=<tvPort>
netsh advfirewall firewall add rule name="CS2 Server 2" dir=in action=allow protocol=UDP localport=<port>
netsh advfirewall firewall add rule name="CS2 GOTV 2" dir=in action=allow protocol=UDP localport=<tvPort>
```

### Changing Ports

Edit `config.json` under `instances.1` and `instances.2`. The dashboard, start scripts, and server manager all read from this file.

## Hardware Recommendations

### Single Server Instance
| Component | Minimum | Recommended |
|-----------|---------|-------------|
| CPU | 2 cores @ 3.0GHz | 4 cores @ 3.5GHz+ |
| RAM | 4 GB | 8 GB |
| Disk | 50 GB SSD | 100 GB NVMe |
| Network | 100 Mbps | 1 Gbps |

### Dual Server Instances (Running 2 Matches)
| Component | Minimum | Recommended |
|-----------|---------|-------------|
| CPU | 4 cores @ 3.0GHz | 6+ cores @ 3.5GHz+ |
| RAM | 8 GB | 16 GB |
| Disk | 50 GB SSD | 100 GB NVMe |
| Network | 100 Mbps | 1 Gbps |

Running 2 instances doubles CPU and RAM usage. Each CS2 server instance typically uses 1-2 CPU cores and 2-4 GB RAM.

## Monitoring Performance

### From Dashboard
The **Servers** page shows real-time CPU time and memory usage for each running instance.

### From RCON
```
rcon status              // Shows tickrate, player count, map
rcon net_status          // Network statistics
```

### Key Metrics
- **Server FPS**: Should match tickrate (64+). Drops indicate CPU bottleneck.
- **Choke**: Packets server couldn't send. Indicates bandwidth issue.
- **Loss**: Packets that didn't arrive. Indicates network quality issue.
- **Memory**: Each instance uses ~2-4 GB. Watch for leaks over long sessions.

## Player-Side Settings

Players should ensure their client settings allow maximum rates:
```
cl_updaterate 128
cl_cmdrate 128
rate 786432
```

These are typically set automatically by the game, but tournament organizers sometimes distribute config files to ensure consistency.
