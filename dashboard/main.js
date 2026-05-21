const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const ConfigStore = require('./lib/config-store');
const RconClient = require('./lib/rcon');
const ServerManager = require('./lib/server-manager');
const MatchManager = require('./lib/match-manager');
const LogWatcher = require('./lib/log-watcher');
const StatsReader = require('./lib/stats-reader');
const DemoManager = require('./lib/demo-manager');
const SystemMonitor = require('./lib/system-monitor');
const WebhookServer = require('./lib/webhook-server');

const { execSync: execSyncMain } = require('child_process');

/**
 * Find the IP address where a TCP port is LISTENING (via netstat).
 * Falls back to 127.0.0.1 if not found.
 */
function findListeningHost(port) {
  try {
    const result = execSyncMain(`netstat -ano | findstr LISTENING | findstr :${port}`, {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'ignore']
    });
    const lines = result.trim().split('\n');
    for (const line of lines) {
      const match = line.match(/TCP\s+([\d.:]+):(\d+)/);
      if (match && parseInt(match[2]) === port) {
        const host = match[1];
        // CS2 binds to 0.0.0.0 (or [::] for IPv6) when launched with -ip 0.0.0.0.
        // Those are bind-all addresses — you can't connect to them as a client.
        // Use loopback instead since the dashboard runs on the same host.
        if (host === '0.0.0.0' || host === '[::]' || host === '::') return '127.0.0.1';
        return host;
      }
    }
  } catch {
    // ignore
  }
  return '127.0.0.1';
}

let mainWindow;
const config = new ConfigStore();
const serverManager = new ServerManager(config);
const rconClients = { 1: null, 2: null };
const logWatchers = { 1: null, 2: null };
const webhookServer = new WebhookServer();
const systemMonitor = new SystemMonitor();

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    title: 'CS2 Tournament Dashboard',
    backgroundColor: '#0f0f1a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));
  mainWindow.setMenuBarVisibility(false);

  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools();
  }
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  // Cleanup
  Object.values(rconClients).forEach(c => c && c.disconnect());
  Object.values(logWatchers).forEach(w => w && w.stop());
  webhookServer.stop();
  systemMonitor.stop();
  app.quit();
});

// =============================================================================
// IPC Handlers - Settings
// =============================================================================
ipcMain.handle('config:get', (_, key) => config.get(key));
ipcMain.handle('config:set', (_, key, value) => config.set(key, value));
ipcMain.handle('config:getAll', () => config.getAll());

ipcMain.handle('dialog:selectFolder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    title: 'Select CS2 Server Directory'
  });
  return result.canceled ? null : result.filePaths[0];
});

// =============================================================================
// IPC Handlers - Server Management
// =============================================================================
ipcMain.handle('server:start', async (_, instance) => {
  try {
    const pid = await serverManager.start(instance);
    clearLoadedMatch(instance);
    return { success: true, pid };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('server:stop', async (_, instance) => {
  try {
    await serverManager.stop(instance);
    clearLoadedMatch(instance);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('server:status', async (_, instance) => {
  return serverManager.getStatus(instance);
});

ipcMain.handle('server:statusAll', async () => {
  return {
    1: await serverManager.getStatus(1),
    2: await serverManager.getStatus(2)
  };
});

// =============================================================================
// IPC Handlers - RCON
// =============================================================================
ipcMain.handle('rcon:connect', async (_, instance) => {
  try {
    const port = config.get(`server${instance}Port`);
    const password = config.get(`server${instance}Rcon`) || '';

    if (rconClients[instance]) {
      rconClients[instance].disconnect();
    }

    // Find which IP the server is actually listening on
    const host = await findListeningHost(port);

    rconClients[instance] = new RconClient(host, port, password);
    await rconClients[instance].connect();
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('rcon:exec', async (_, instance, command) => {
  try {
    if (!rconClients[instance] || !rconClients[instance].isConnected()) {
      return { success: false, error: 'Not connected. Connect to RCON first.' };
    }
    const response = await rconClients[instance].exec(command);
    return { success: true, response };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('rcon:disconnect', async (_, instance) => {
  if (rconClients[instance]) {
    rconClients[instance].disconnect();
    rconClients[instance] = null;
  }
  return { success: true };
});

// =============================================================================
// IPC Handlers - Match Management
// =============================================================================
ipcMain.handle('match:list', async () => {
  const repoDir = path.join(__dirname, '..');
  return MatchManager.listConfigs(repoDir);
});

ipcMain.handle('match:load', async (_, filename) => {
  const repoDir = path.join(__dirname, '..');
  return MatchManager.loadConfig(repoDir, filename);
});

ipcMain.handle('match:save', async (_, filename, data) => {
  const repoDir = path.join(__dirname, '..');
  return MatchManager.saveConfig(repoDir, filename, data);
});

ipcMain.handle('match:delete', async (_, filename) => {
  const repoDir = path.join(__dirname, '..');
  return MatchManager.deleteConfig(repoDir, filename);
});

// Auto-incrementing match ID counter
let nextMatchId = Math.floor(Date.now() / 1000);

// Per-instance "currently loaded match" tracking. Persisted across dashboard
// restarts; cleared when a server is started or stopped from the dashboard.
function getLoadedMatches() {
  return config.get('loadedMatches') || {};
}
function setLoadedMatch(instance, info) {
  const all = getLoadedMatches();
  all[instance] = info;
  config.set('loadedMatches', all);
}
function clearLoadedMatch(instance) {
  const all = getLoadedMatches();
  if (all[instance]) {
    delete all[instance];
    config.set('loadedMatches', all);
  }
}

// Probe MatchZy via RCON `get5_status` and return a normalised snapshot
// or null if RCON isn't connected / the response isn't parseable.
async function probeMatchZyStatus(instance) {
  const client = rconClients[instance];
  if (!client || !client.isConnected()) return null;
  try {
    const raw = await client.exec('get5_status');
    // MatchZy wraps JSON in possible log prefixes; extract the first {...} block.
    const match = raw && raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const data = JSON.parse(match[0]);
    return {
      matchid: data.matchid != null ? data.matchid : null,
      phase: data.gamestate_string || (data.gamestate != null ? String(data.gamestate) : null),
      loadedConfigFile: data.loaded_config_file || null,
      team1: (data.team1 && data.team1.name) || null,
      team2: (data.team2 && data.team2.name) || null
    };
  } catch {
    return null;
  }
}

// Ensure RCON is connected for `instance`, attempting a fresh connect if not.
// Returns { success, error? }.
async function ensureRconConnected(instance) {
  const existing = rconClients[instance];
  if (existing && existing.isConnected()) return { success: true };
  try {
    const port = config.get(`server${instance}Port`);
    const password = config.get(`server${instance}Rcon`) || '';
    if (!port) return { success: false, error: `Server ${instance} port not configured` };
    if (existing) existing.disconnect();
    const host = await findListeningHost(port);
    rconClients[instance] = new RconClient(host, port, password);
    await rconClients[instance].connect();
    return { success: true };
  } catch (err) {
    return { success: false, error: `RCON connect failed: ${err.message}` };
  }
}

ipcMain.handle('match:getLoadedAll', async () => {
  const stored = getLoadedMatches();
  const result = {};
  for (const inst of [1, 2]) {
    const live = await probeMatchZyStatus(inst);
    const entry = stored[inst] ? { ...stored[inst] } : null;

    if (entry && live) {
      entry.phase = live.phase;
      // If matchid disagrees, surface it so the UI can flag drift.
      if (live.matchid != null && String(live.matchid) !== String(entry.matchid)) {
        entry.mismatch = true;
        entry.liveMatchid = live.matchid;
      }
    } else if (!entry && live && live.matchid != null) {
      // Match was loaded outside the dashboard — show what we can probe.
      result[inst] = {
        external: true,
        matchid: live.matchid,
        team1: live.team1 || 'Team 1',
        team2: live.team2 || 'Team 2',
        phase: live.phase,
        numMaps: null,
        filename: '(loaded externally)',
        loadedAt: null
      };
      continue;
    }
    if (entry) result[inst] = entry;
  }
  return result;
});

ipcMain.handle('match:clearLoaded', async (_, instance) => {
  clearLoadedMatch(instance);
  return { success: true };
});

ipcMain.handle('match:endMatch', async (_, instance) => {
  try {
    const client = rconClients[instance];
    if (!client || !client.isConnected()) {
      return { success: false, error: 'RCON not connected to server ' + instance };
    }
    const response = await client.exec('matchzy_endmatch');
    clearLoadedMatch(instance);
    return { success: true, response };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// Full orchestrated load: connect RCON if needed → end any stale match →
// rewrite the deployed file with a unique numeric matchid → matchzy_loadmatch
// → poll get5_status until MatchZy confirms the load (or time out).
ipcMain.handle('match:loadOnServer', async (_, instance, filename) => {
  try {
    const serverDir = config.get('serverDir');
    if (!serverDir) return { success: false, error: 'Server directory not configured' };

    const repoDir = path.join(__dirname, '..');
    const srcFile = path.join(repoDir, 'get5', filename);
    if (!fs.existsSync(srcFile)) {
      return { success: false, error: `Config file not found: ${srcFile}` };
    }
    const matchData = JSON.parse(fs.readFileSync(srcFile, 'utf8'));

    // 1) RCON must be alive — auto-connect on first load click.
    const conn = await ensureRconConnected(instance);
    if (!conn.success) return conn;

    // 2) Clear any stale match. MatchZy rejects a fresh load with
    //    "A match is already setup with id: X". `matchzy_endmatch` resolves
    //    that; if nothing was loaded it's a no-op (best effort).
    try { await rconClients[instance].exec('matchzy_endmatch'); } catch { /* ignore */ }

    // 3) Assign a fresh numeric matchid and deploy the file. MatchZy 0.8+
    //    requires `matchid` to deserialize as a long — coerce just in case
    //    the source JSON has a string.
    const matchId = MatchManager.coerceMatchId(nextMatchId++);
    matchData.matchid = matchId;
    const destFile = path.join(serverDir, 'game', 'csgo', 'get5', filename);
    fs.writeFileSync(destFile, JSON.stringify(matchData, null, 2), 'utf8');

    // 4) Trigger the load.
    const loadResponse = await rconClients[instance].exec(`matchzy_loadmatch get5/${filename}`);

    // 5) Poll get5_status for up to ~4s waiting for MatchZy to confirm the
    //    load (gamestate transitions from "none" → "warmup" and matchid
    //    appears). If we never see it, the load almost certainly failed —
    //    surface the RCON response so the user can see why.
    let confirmed = null;
    for (let i = 0; i < 8; i++) {
      await new Promise(r => setTimeout(r, 500));
      const status = await probeMatchZyStatus(instance);
      if (status && status.matchid != null && status.phase && status.phase !== 'none') {
        confirmed = status;
        break;
      }
    }

    if (!confirmed) {
      clearLoadedMatch(instance);
      return {
        success: false,
        error: 'Match load did not confirm within 4s. Check the CS2 server console for [MatchZy] details (failed loads only print the reason there, not in chat).',
        response: loadResponse
      };
    }

    setLoadedMatch(instance, {
      filename,
      matchid: matchId,
      numMaps: matchData.num_maps || null,
      team1: (matchData.team1 && matchData.team1.name) || 'Team 1',
      team2: (matchData.team2 && matchData.team2.name) || 'Team 2',
      loadedAt: Date.now(),
      phase: confirmed.phase
    });

    return {
      success: true,
      response: loadResponse,
      matchId,
      phase: confirmed.phase,
      message: `Loaded "${filename}" — gamestate: ${confirmed.phase}. Players can now connect and !ready.`
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// =============================================================================
// IPC Handlers - Scoreboard (RCON polling + webhook events)
// =============================================================================
ipcMain.handle('scoreboard:getStatus', async (_, instance) => {
  try {
    if (!rconClients[instance] || !rconClients[instance].isConnected()) {
      return { success: false, error: 'RCON not connected' };
    }
    const response = await rconClients[instance].exec('status');
    return { success: true, response };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('webhook:getEvents', () => {
  return webhookServer.getRecentEvents();
});

ipcMain.handle('webhook:start', async () => {
  const port = config.get('webhookPort');
  await webhookServer.start(port);
  return { success: true, port };
});

ipcMain.handle('webhook:stop', async () => {
  webhookServer.stop();
  return { success: true };
});

ipcMain.handle('webhook:isRunning', () => {
  return webhookServer.isRunning();
});

// Forward webhook events to renderer
webhookServer.on('event', (event) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('webhook:event', event);
  }
});

// =============================================================================
// IPC Handlers - Stats
// =============================================================================
ipcMain.handle('stats:list', async () => {
  const serverDir = config.get('serverDir');
  if (!serverDir) return [];
  return StatsReader.listStats(serverDir);
});

ipcMain.handle('stats:load', async (_, filename) => {
  const serverDir = config.get('serverDir');
  if (!serverDir) return null;
  return StatsReader.loadStats(serverDir, filename);
});

// =============================================================================
// IPC Handlers - Logs
// =============================================================================
ipcMain.handle('logs:start', async (_, instance) => {
  const serverDir = config.get('serverDir');
  if (!serverDir) return { success: false, error: 'Server directory not configured' };

  if (logWatchers[instance]) {
    logWatchers[instance].stop();
  }

  logWatchers[instance] = new LogWatcher(serverDir, instance);
  logWatchers[instance].on('line', (line) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('logs:line', { instance, line });
    }
  });
  logWatchers[instance].start();
  return { success: true };
});

ipcMain.handle('logs:stop', async (_, instance) => {
  if (logWatchers[instance]) {
    logWatchers[instance].stop();
    logWatchers[instance] = null;
  }
  return { success: true };
});

// =============================================================================
// IPC Handlers - Demos
// =============================================================================
ipcMain.handle('demos:list', async (_, instance) => {
  const serverDir = config.get('serverDir');
  if (!serverDir) return [];
  return DemoManager.listDemos(serverDir, instance);
});

ipcMain.handle('demos:delete', async (_, filepath) => {
  return DemoManager.deleteDemo(filepath);
});

ipcMain.handle('demos:openFolder', async (_, instance) => {
  const serverDir = config.get('serverDir');
  if (!serverDir) return;
  const { shell } = require('electron');
  const demosDir = path.join(serverDir, 'game', 'csgo', 'demos', `server${instance}`);
  shell.openPath(demosDir);
});

// =============================================================================
// IPC Handlers - System Monitor
// =============================================================================
ipcMain.handle('monitor:getUsage', async () => {
  const status1 = await serverManager.getStatus(1);
  const status2 = await serverManager.getStatus(2);
  const pids = [];
  if (status1.running && status1.pid) pids.push({ instance: 1, pid: status1.pid });
  if (status2.running && status2.pid) pids.push({ instance: 2, pid: status2.pid });
  return systemMonitor.getUsage(pids);
});

// =============================================================================
// IPC Handlers - Repo path helper
// =============================================================================
ipcMain.handle('app:getRepoDir', () => path.join(__dirname, '..'));
