const { app, BrowserWindow, ipcMain, dialog, Tray, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const paths = require('./lib/paths');
const ConfigStore = require('./lib/config-store');
const RconClient = require('./lib/rcon');
const ServerManager = require('./lib/server-manager');
const MatchManager = require('./lib/match-manager');
const TeamManager = require('./lib/team-manager');
const HealthCheck = require('./lib/health-check');
const Installer = require('./lib/installer');
const VersionCheck = require('./lib/version-check');
const os = require('os');
const LogWatcher = require('./lib/log-watcher');
const StatsReader = require('./lib/stats-reader');
const DemoManager = require('./lib/demo-manager');
const BackupManager = require('./lib/backup-manager');
const SystemMonitor = require('./lib/system-monitor');
const WebhookServer = require('./lib/webhook-server');
const Notifier = require('./lib/notifier');
const EventDispatcher = require('./lib/event-dispatcher');
const HistoryStore = require('./lib/history-store');
const RulesManager = require('./lib/rules-manager');
const RoundGenerator = require('./lib/round-generator');
const MapPool = require('./lib/map-pool');

const crypto = require('crypto');
const { execSync: execSyncMain } = require('child_process');

/**
 * Find the IP address where a TCP port is LISTENING (via netstat).
 * Falls back to 127.0.0.1 if not found.
 */
function findListeningHost(port) {
  // Port is interpolated into a shell command — only ever pass a number.
  port = parseInt(port, 10);
  if (!Number.isFinite(port) || port <= 0 || port > 65535) return '127.0.0.1';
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
let tray = null;
let isQuitting = false;

// Only one dashboard may run: two instances would fight over the webhook
// port, server PIDs, and config.json. A second launch just focuses the
// existing window (which may be hidden in the tray).
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

paths.ensureSeeded(); // packaged builds: create userData config.json + get5/ on first run
const config = new ConfigStore();
const serverManager = new ServerManager(config);
const rconClients = {}; // instance -> RconClient, created lazily
const logWatchers = {}; // instance -> LogWatcher, created lazily
// Tag each incoming MatchZy event with the server instance it came from by
// matching its matchid against the per-instance loaded-match records.
const webhookServer = new WebhookServer({
  // Only accept events carrying the shared secret the dashboard configures
  // on each server at match load (matchzy_remote_log_header_*).
  getSecret: () => getWebhookSecret(),
  decorate(event) {
    if (event.matchid == null) return event;
    const all = config.get('loadedMatches') || {};
    for (const [inst, info] of Object.entries(all)) {
      if (info && String(info.matchid) === String(event.matchid)) {
        return { ...event, instance: parseInt(inst, 10) };
      }
    }
    return event;
  }
});
const systemMonitor = new SystemMonitor();
const installer = new Installer();

// Shared secret sent by MatchZy with every event POST (as an HTTP header the
// dashboard sets via matchzy_remote_log_header_*). The receiver rejects any
// event that doesn't carry it (401) — see webhook-server.js.
function getWebhookSecret() {
  let secret = config.get('webhookSecret');
  if (!secret) {
    secret = crypto.randomBytes(16).toString('hex');
    config.set('webhookSecret', secret);
  }
  return secret;
}

// Start the local event receiver if it isn't running. Returns {success,error}.
async function ensureWebhookStarted() {
  if (webhookServer.isRunning()) return { success: true, port: webhookServer.port };
  try {
    const port = config.get('webhookPort');
    if (!port) return { success: false, error: 'Webhook port not configured' };
    // Bind is config-gated: localhost by default; set webhook.bind in
    // config.json (e.g. "0.0.0.0") to receive events from remote servers —
    // the shared-secret check covers the wider exposure.
    await webhookServer.start(port, config.get('webhookBind') || '127.0.0.1');
    return { success: true, port };
  } catch (err) {
    const hint = err && err.code === 'EADDRINUSE'
      ? ' (port in use — is another dashboard instance running?)'
      : '';
    return { success: false, error: `${err.message}${hint}` };
  }
}

// Forward events to an external URL / Discord when configured (Webhooks page).
const notifier = new Notifier({
  getConfig: () => ({
    url: config.get('extWebhookUrl') || '',
    headerKey: config.get('extWebhookHeaderKey') || '',
    headerValue: config.get('extWebhookHeaderValue') || '',
    events: config.get('extWebhookEvents') || null
  }),
  getMatchContext: (event) => {
    if (event.instance != null) {
      const all = config.get('loadedMatches') || {};
      return all[event.instance] || null;
    }
    return null;
  },
  onStatus: (status) => {
    if (!status.ok && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('notifier:status', status);
    }
  }
});
// Typed event pipeline: every incoming event is normalised by the dispatcher,
// folded into a per-instance live snapshot, persisted, forwarded, and pushed
// to the renderer — one place instead of scattered .on('event') handlers.
const dispatcher = new EventDispatcher();
const historyStore = new HistoryStore(paths.dataDir());

webhookServer.on('event', (event) => {
  const typed = dispatcher.dispatch(event) || event;

  notifier.handleEvent(typed);

  // Global JSONL log (the in-memory ring only holds the last 200) plus the
  // per-match history file the History page reads. Rotated at 20MB (keeping
  // one previous generation) so a long event can't grow it unbounded, and
  // appended asynchronously — this runs on the main thread per event.
  try {
    const eventLog = path.join(paths.dataDir(), 'webhook-events.jsonl');
    try {
      if (fs.statSync(eventLog).size > 20 * 1024 * 1024) {
        try { fs.unlinkSync(eventLog + '.1'); } catch { /* first rotation */ }
        fs.renameSync(eventLog, eventLog + '.1');
      }
    } catch { /* no log yet */ }
    fs.appendFile(eventLog, JSON.stringify(typed) + '\n', () => {});
  } catch { /* history is best effort */ }
  historyStore.append(typed);
  // The series is over — fold its (now complete) event log into a stored
  // summary. Must run after append() so the fold includes this event.
  if (typed.type === 'series_end' && typed.matchid != null) {
    historyStore.writeSummary(typed.matchid);
  }

  if (mainWindow && !mainWindow.isDestroyed()) {
    // Raw feed (Scoreboard/Webhooks event lists)…
    mainWindow.webContents.send('webhook:event', typed);
    // …and the typed push that drives score/phase updates without RCON.
    if (typed.instance != null) {
      mainWindow.webContents.send('match:event', {
        instance: typed.instance,
        event: typed,
        live: dispatcher.liveState(typed.instance)
      });
    }
  }
});

function createWindow() {
  // Reopen where the user left the window last time (runtime state, not
  // config.json). Ignored when the saved position is nonsense (e.g. a
  // disconnected second monitor) — Electron clamps size, and maximize state
  // is restored explicitly below.
  const saved = config.get('windowBounds') || {};
  mainWindow = new BrowserWindow({
    width: saved.width || 1400,
    height: saved.height || 900,
    x: Number.isFinite(saved.x) ? saved.x : undefined,
    y: Number.isFinite(saved.y) ? saved.y : undefined,
    minWidth: 1100,
    minHeight: 700,
    title: 'CS2 Tournament Dashboard',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    backgroundColor: '#0b0e14',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  if (saved.maximized) mainWindow.maximize();

  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));
  mainWindow.setMenuBarVisibility(false);

  // Closing the window keeps the dashboard (and its servers, watchers, and
  // event receiver) alive in the tray; only Quit — tray menu or app menu —
  // actually exits.
  mainWindow.on('close', (e) => {
    saveWindowBounds();
    if (!isQuitting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });

  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools();
  }
}

function saveWindowBounds() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    const maximized = mainWindow.isMaximized();
    // getBounds() while maximized reports the work area; keep the last
    // normal bounds instead so un-maximizing later looks right.
    const bounds = maximized ? mainWindow.getNormalBounds() : mainWindow.getBounds();
    config.set('windowBounds', { ...bounds, maximized });
  } catch { /* cosmetic */ }
}

// =============================================================================
// Tray. The dashboard is a long-running operator tool — it lives in the tray
// with per-server status, and the window is just a view onto it.
// =============================================================================
function showMainWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
}

async function refreshTrayMenu() {
  if (!tray) return;
  const items = [
    { label: 'Open Dashboard', click: showMainWindow },
    { type: 'separator' }
  ];
  try {
    for (const inst of config.listInstances()) {
      const status = await serverManager.getStatus(inst);
      items.push({
        label: `Server ${inst}: ${status.running ? 'Running' : 'Stopped'}`,
        enabled: false
      });
    }
    items.push({ type: 'separator' });
  } catch { /* config briefly unreadable — menu still has Open/Quit */ }
  items.push({ label: 'Quit', click: () => app.quit() });
  tray.setContextMenu(Menu.buildFromTemplate(items));
}

function createTray() {
  // Windows tray wants an .ico; icon.png is the fallback for dev setups
  // that predate the generated .ico.
  const icoPath = path.join(__dirname, 'assets', 'icon.ico');
  const iconPath = fs.existsSync(icoPath) ? icoPath : path.join(__dirname, 'assets', 'icon.png');
  try {
    tray = new Tray(iconPath);
  } catch {
    return; // no tray (e.g. headless test run) — close will still hide
  }
  tray.setToolTip('CS2 Tournament Dashboard');
  tray.on('click', showMainWindow);
  refreshTrayMenu();
  setInterval(refreshTrayMenu, 15000);
}

// =============================================================================
// Auto-update. Only the NSIS-installed flavor can self-update; the portable
// exe (PORTABLE_EXECUTABLE_DIR set) and dev runs fall back to the manual
// version check in the update:check handler below.
// =============================================================================
const isPortableBuild = !!process.env.PORTABLE_EXECUTABLE_DIR;
let autoUpdater = null;
let updateState = { status: 'idle', version: null, error: null };

function setUpdateState(state) {
  updateState = state;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update:event', { ...updateState, current: app.getVersion() });
  }
}

if (app.isPackaged && !isPortableBuild) {
  try {
    autoUpdater = require('electron-updater').autoUpdater;
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('update-available', (info) => setUpdateState({ status: 'downloading', version: info.version }));
    autoUpdater.on('update-not-available', () => setUpdateState({ status: 'up-to-date', version: app.getVersion() }));
    autoUpdater.on('update-downloaded', (info) => setUpdateState({ status: 'downloaded', version: info.version }));
    autoUpdater.on('error', (err) => setUpdateState({ status: 'error', error: err.message }));
  } catch { /* module missing — manual check below still works */ }
}

app.whenReady().then(() => {
  if (!gotSingleInstanceLock) return; // this process is about to quit
  createWindow();
  createTray();
  // Check shortly after launch so a failed update check never delays startup.
  if (autoUpdater) {
    setTimeout(() => autoUpdater.checkForUpdates().catch(() => {}), 3000);
  }
  // Auto-start the event receiver so match events are captured even if the
  // Webhooks page is never opened.
  if (config.get('webhookEnabled')) {
    ensureWebhookStarted().then((res) => {
      if (!res.success) console.error(`Webhook receiver failed to start: ${res.error}`);
    });
  }
});

// Cleanup happens on explicit Quit (tray menu / updater restart), not on
// window close — closing just hides to the tray and everything keeps running.
app.on('before-quit', () => {
  isQuitting = true;
  Object.values(rconClients).forEach(c => c && c.disconnect());
  Object.values(logWatchers).forEach(w => w && w.stop());
  webhookServer.stop();
  systemMonitor.stop();
  installer.cancel();
  if (tray) {
    tray.destroy();
    tray = null;
  }
});

app.on('window-all-closed', () => {
  // Reached only while quitting (close is otherwise intercepted to hide);
  // let the quit finish.
  app.quit();
});

// =============================================================================
// IPC Handlers - Settings
// =============================================================================
ipcMain.handle('config:get', (_, key) => config.get(key));
ipcMain.handle('config:set', (_, key, value) => {
  try {
    config.set(key, value);
    return { success: true };
  } catch (err) {
    // e.g. config.json is invalid JSON — surface instead of clobbering it
    return { success: false, error: err.message };
  }
});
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
    setDesiredRunning(instance, true);
    delete crashNotified[instance];
    return { success: true, pid };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('server:stop', async (_, instance) => {
  try {
    const res = await gracefulStop(instance);
    clearLoadedMatch(instance);
    delete crashNotified[instance];
    return { success: true, graceful: res.graceful };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('server:status', async (_, instance) => {
  return serverManager.getStatus(instance);
});

ipcMain.handle('server:statusAll', async () => {
  const result = {};
  for (const inst of config.listInstances()) {
    result[inst] = await serverManager.getStatus(inst);
  }
  return result;
});

// =============================================================================
// IPC Handlers - Server Instances (add / remove / list)
// =============================================================================
ipcMain.handle('instances:list', () => config.listInstances());

ipcMain.handle('instances:add', () => {
  try {
    return { success: true, instance: config.addInstance() };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('instances:remove', async (_, instance) => {
  try {
    const status = await serverManager.getStatus(instance);
    if (status.running) {
      return { success: false, error: `Server ${instance} is running — stop it before removing` };
    }
    setDesiredRunning(instance, false);
    if (rconClients[instance]) {
      rconClients[instance].disconnect();
      delete rconClients[instance];
    }
    if (logWatchers[instance]) {
      logWatchers[instance].stop();
      delete logWatchers[instance];
    }
    config.removeInstance(instance);
    clearLoadedMatch(instance);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// =============================================================================
// IPC Handlers - RCON
// =============================================================================
ipcMain.handle('rcon:connect', async (_, instance) => {
  try {
    instance = requireInstance(instance);
    if (instance == null) return { success: false, error: 'Unknown server instance' };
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
    // Auto-connect so the console works without a manual Connect step.
    // ensureRconConnected is defined below (hoisted function declaration).
    const conn = await ensureRconConnected(instance);
    if (!conn.success) return { success: false, error: conn.error };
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
  return MatchManager.listConfigs(paths.dataDir());
});

ipcMain.handle('match:load', async (_, filename) => {
  if (!isSafeMatchFilename(filename)) return { success: false, error: 'Invalid match filename' };
  return MatchManager.loadConfig(paths.dataDir(), filename);
});

ipcMain.handle('match:save', async (_, filename, data) => {
  if (!isSafeMatchFilename(filename)) return { success: false, error: 'Invalid match filename — use letters, digits, dot, dash, underscore, ending in .json' };
  return MatchManager.saveConfig(paths.dataDir(), filename, data);
});

ipcMain.handle('match:delete', async (_, filename) => {
  if (!isSafeMatchFilename(filename)) return { success: false, error: 'Invalid match filename' };
  return MatchManager.deleteConfig(paths.dataDir(), filename);
});

// =============================================================================
// IPC Handlers - Team Library
// =============================================================================
ipcMain.handle('teams:list', () => {
  return TeamManager.listTeams(paths.dataDir());
});

ipcMain.handle('teams:save', (_, team) => {
  return TeamManager.saveTeam(paths.dataDir(), team);
});

ipcMain.handle('teams:delete', (_, id) => {
  return TeamManager.deleteTeam(paths.dataDir(), id);
});

// Auto-incrementing match ID counter. The last issued ID is persisted so a
// dashboard restart can't reissue one from the previous session — history
// files are keyed by matchid, so a reused ID silently merges two different
// series into one history/stats rollup.
function issueMatchId() {
  const last = parseInt(config.get('lastMatchId'), 10) || 0;
  const id = Math.max(last + 1, Math.floor(Date.now() / 1000));
  config.set('lastMatchId', id);
  return id;
}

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
    // Map scores are present in newer MatchZy builds (get5-compatible fields);
    // read them defensively and return null when absent.
    const mapScore = (team) => {
      if (!team) return null;
      if (team.current_map_score != null) return team.current_map_score;
      if (team.score != null) return team.score;
      return null;
    };
    const seriesScore = (team) => (team && team.series_score != null ? team.series_score : null);
    return {
      matchid: data.matchid != null ? data.matchid : null,
      phase: data.gamestate_string || (data.gamestate != null ? String(data.gamestate) : null),
      loadedConfigFile: data.loaded_config_file || null,
      team1: (data.team1 && data.team1.name) || null,
      team2: (data.team2 && data.team2.name) || null,
      team1Score: mapScore(data.team1),
      team2Score: mapScore(data.team2),
      team1Series: seriesScore(data.team1),
      team2Series: seriesScore(data.team2)
    };
  } catch {
    return null;
  }
}

// Ensure RCON is connected for `instance`, attempting a fresh connect if not.
// Returns { success, error? }.
// Instance numbers arrive from the renderer — resolve them against the
// configured list before they reach file paths, netstat, or RCON. Returns
// the normalized integer id, or null for anything unknown.
function requireInstance(raw) {
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && config.listInstances().includes(n) ? n : null;
}

// Match config filenames land in fs paths and RCON commands — same rules as
// the files the builder itself produces.
function isSafeMatchFilename(filename) {
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.json$/.test(String(filename || '')) &&
    !String(filename).includes('..');
}

async function ensureRconConnected(instance) {
  if (requireInstance(instance) == null) {
    return { success: false, error: 'Unknown server instance' };
  }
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

// =============================================================================
// Supervisor. The dashboard remembers which servers are SUPPOSED to be
// running (desiredRunning, runtime state) and polls actual status; a server
// that is desired but gone has crashed. The renderer gets a persistent
// "Restart & restore" toast — or, when server.autoRestart is set in
// config.json, the restore runs unattended.
// =============================================================================
function getDesiredRunning() {
  return config.get('desiredRunning') || {};
}
function setDesiredRunning(instance, desired) {
  const all = getDesiredRunning();
  if (desired) all[instance] = true;
  else delete all[instance];
  config.set('desiredRunning', all);
}

// Graceful stop: warn anyone connected, stop the GOTV recording cleanly,
// ask the server to quit, and only escalate to taskkill if it lingers.
async function gracefulStop(instance) {
  setDesiredRunning(instance, false);
  const status = await serverManager.getStatus(instance);
  if (!status.running) {
    await serverManager.stop(instance); // clears the stored PID
    return { success: true, graceful: false };
  }

  let graceful = false;
  const conn = await ensureRconConnected(instance);
  if (conn.success) {
    const client = rconClients[instance];
    try { await client.exec('css_asay Server shutting down in 5 seconds'); } catch { /* no CSS yet */ }
    try { await client.exec('tv_stoprecord'); } catch { /* not recording */ }
    await new Promise(r => setTimeout(r, 5000));
    try {
      await client.exec('quit');
      graceful = true;
    } catch { /* connection may drop as the server dies — that's success too */ graceful = true; }
    client.disconnect();
    delete rconClients[instance];
  }

  // Wait for the process to actually exit (quit takes a moment).
  if (graceful) {
    for (let i = 0; i < 10; i++) {
      await new Promise(r => setTimeout(r, 1000));
      const s = await serverManager.getStatus(instance);
      if (!s.running) {
        config.set(`server${instance}Pid`, 0);
        return { success: true, graceful: true };
      }
    }
  }

  // RCON unreachable or quit ignored — hard kill.
  await serverManager.stop(instance);
  return { success: true, graceful };
}

// Crash restart: start the server, wait for RCON, reload the match that was
// on it, and report the newest round backup so the UI can offer a restore.
async function restartAndRestore(instance) {
  const match = getLoadedMatches()[instance] || null;
  try {
    await serverManager.start(instance);
  } catch (err) {
    return { success: false, error: err.message };
  }
  setDesiredRunning(instance, true);

  // CS2 boot: poll RCON up to ~2 minutes.
  let connected = false;
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 3000));
    const conn = await ensureRconConnected(instance);
    if (conn.success) { connected = true; break; }
  }
  if (!connected) {
    return { success: false, error: 'Server started but RCON never came up (2 min). Check the server console.' };
  }

  let matchReloaded = false;
  let backup = null;
  if (match && match.filename && !match.external) {
    const res = await loadMatchOnInstance(instance, match.filename);
    matchReloaded = !!res.success;
    if (matchReloaded) {
      // The reload got a fresh matchid, but backups belong to the crashed
      // one — offer the newest round of the OLD match.
      try {
        const serverDir = config.get('serverDir');
        const all = BackupManager.listBackups(serverDir)
          .filter(b => String(b.matchid) === String(match.matchid));
        const newest = all
          .flatMap(b => b.rounds)
          .sort((a, b) => b.round - a.round)[0];
        if (newest) backup = { filename: newest.filename, round: newest.round };
      } catch { /* backups are optional */ }
    }
  }

  return { success: true, matchReloaded, match, backup };
}

// One crash notification per outage — reset when the server is seen running
// (or deliberately stopped).
const crashNotified = {};
setInterval(async () => {
  let desired;
  try { desired = getDesiredRunning(); } catch { return; }
  for (const inst of Object.keys(desired)) {
    try {
      const status = await serverManager.getStatus(inst);
      if (status.running) {
        delete crashNotified[inst];
        continue;
      }
      if (crashNotified[inst]) continue;
      // Set before the restart attempt: restartAndRestore can take longer
      // than one 15s tick, and an overlapping tick must not start a second
      // restart of the same instance.
      crashNotified[inst] = true;

      const match = getLoadedMatches()[inst] || null;
      try {
        if (config.get('autoRestart')) {
          const result = await restartAndRestore(parseInt(inst, 10));
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('supervisor:autoRestarted', { instance: parseInt(inst, 10), result });
          }
        } else if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('supervisor:crash', { instance: parseInt(inst, 10), match });
        }
      } catch (err) {
        // A failed auto-restart used to vanish into a bare catch with the
        // notified flag already set — silent, and never retried. Log it and
        // fall back to the normal crash alert so the user still gets the
        // one-click Restart & restore.
        console.error(`[supervisor] auto-restart of instance ${inst} failed:`, err.message);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('supervisor:crash', { instance: parseInt(inst, 10), match, error: err.message });
        }
      }
    } catch { /* status check failed — try again next tick */ }
  }
}, 15000);

ipcMain.handle('supervisor:restartAndRestore', async (_, instance) => {
  return restartAndRestore(instance);
});

// =============================================================================
// Match queue. Each server has an ordered list of match configs to play;
// series_end marks the current one done and offers (or auto-loads) the next.
// Runtime state in the electron-store, beside loadedMatches.
// =============================================================================
function getQueues() {
  return config.get('matchQueue') || {};
}
function setQueue(instance, list) {
  const all = getQueues();
  if (list && list.length > 0) all[instance] = list;
  else delete all[instance];
  config.set('matchQueue', all);
}

function queuePush(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('queue:changed', getQueues());
    if (payload) mainWindow.webContents.send('queue:event', payload);
  }
}

ipcMain.handle('queue:get', () => getQueues());

ipcMain.handle('queue:add', (_, instance, filenames) => {
  instance = requireInstance(instance);
  if (instance == null) return { success: false, error: 'Unknown server instance' };
  const list = getQueues()[instance] || [];
  const names = (Array.isArray(filenames) ? filenames : [filenames])
    .filter(Boolean)
    .filter(isSafeMatchFilename);
  for (const filename of names) {
    const meta = MatchManager.loadConfig(paths.dataDir(), filename);
    list.push({
      filename,
      team1: (meta.success && meta.data.team1 && meta.data.team1.name) || 'Team 1',
      team2: (meta.success && meta.data.team2 && meta.data.team2.name) || 'Team 2',
      numMaps: (meta.success && meta.data.num_maps) || null,
      addedAt: Date.now()
    });
  }
  setQueue(instance, list);
  queuePush();
  return { success: true, length: list.length };
});

ipcMain.handle('queue:remove', (_, instance, index) => {
  const list = getQueues()[instance] || [];
  if (index < 0 || index >= list.length) return { success: false, error: 'No such queue entry' };
  list.splice(index, 1);
  setQueue(instance, list);
  queuePush();
  return { success: true };
});

ipcMain.handle('queue:move', (_, instance, index, delta) => {
  const list = getQueues()[instance] || [];
  const to = index + delta;
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) {
    return { success: false, error: 'Cannot move that entry' };
  }
  const [item] = list.splice(index, 1);
  list.splice(to, 0, item);
  setQueue(instance, list);
  queuePush();
  return { success: true };
});

// Pop the head of the queue and load it — starting the server first if
// needed. Used by the "Load next" toast, the queue panel, and batch start.
async function queueLoadNext(instance, progress) {
  const log = (message) => {
    if (progress) progress(message);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('batch:log', { instance, message });
    }
  };
  const list = getQueues()[instance] || [];
  const next = list[0];
  if (!next) return { success: false, error: `No matches queued for Server ${instance}` };

  const status = await serverManager.getStatus(instance);
  if (!status.running) {
    log(`Starting Server ${instance}…`);
    try {
      await serverManager.start(instance);
      clearLoadedMatch(instance);
      setDesiredRunning(instance, true);
      delete crashNotified[instance];
    } catch (err) {
      return { success: false, error: err.message };
    }
    log(`Waiting for Server ${instance} to boot (up to 2 min)…`);
    let connected = false;
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 3000));
      const conn = await ensureRconConnected(instance);
      if (conn.success) { connected = true; break; }
    }
    if (!connected) return { success: false, error: 'Server started but RCON never came up (2 min)' };
  }

  log(`Loading ${next.filename} (${next.team1} vs ${next.team2})…`);
  const res = await loadMatchOnInstance(instance, next.filename);
  if (!res.success) return { success: false, error: res.error };

  // Only dequeue after a confirmed load.
  list.shift();
  setQueue(instance, list);
  queuePush();
  log(`Loaded — ${next.team1} vs ${next.team2} is up. ${list.length} match(es) left in queue.`);
  return { success: true, loaded: next, remaining: list.length };
}

ipcMain.handle('queue:loadNext', async (_, instance) => {
  return queueLoadNext(instance);
});

// Series over on a queued server → offer the next match (or, with
// server.autoAdvanceQueue set, load it after a short cooldown so MatchZy
// finishes its own end-of-match work first).
dispatcher.on('series_end', (e) => {
  if (e.instance == null) return;
  const instance = e.instance;
  const next = (getQueues()[instance] || [])[0] || null;
  if (!next) return;
  if (config.get('autoAdvanceQueue')) {
    setTimeout(async () => {
      const result = await queueLoadNext(instance);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('queue:event', { kind: 'autoAdvanced', instance, result });
      }
    }, 20000);
    queuePush({ kind: 'autoAdvancePending', instance, next });
  } else {
    queuePush({ kind: 'seriesEndNext', instance, next });
  }
});

// Batch start: every server with a queue and no loaded match gets its head
// match started+loaded, all in parallel, progress streamed over batch:log.
let batchRunning = false;
ipcMain.handle('queue:batchStart', async () => {
  if (batchRunning) return { success: false, error: 'A batch start is already running' };
  batchRunning = true;
  try {
    const queues = getQueues();
    const loaded = getLoadedMatches();
    const targets = config.listInstances()
      .filter(inst => (queues[inst] || []).length > 0 && !loaded[inst]);
    if (targets.length === 0) {
      return { success: false, error: 'Nothing to start — every queued server already has a match loaded (or no queues are set)' };
    }
    const results = await Promise.all(targets.map(async (inst) => {
      const r = await queueLoadNext(inst);
      return { instance: inst, ...r };
    }));
    return { success: true, results };
  } finally {
    batchRunning = false;
  }
});

// =============================================================================
// IPC Handlers - Map pool
// =============================================================================
function resolveMapPool() {
  return MapPool.resolve({
    dataDir: paths.dataDir(),
    serverDir: config.get('serverDir'),
    // lastActiveDuty is the pre-wingman key (a bare array) — read it as a
    // seed on first run after update, write the new both-pools shape.
    getStored: () => config.get('lastMapPools') || config.get('lastActiveDuty'),
    setStored: (pools) => config.set('lastMapPools', pools)
  });
}

ipcMain.handle('mapPool:get', async () => {
  return resolveMapPool();
});

ipcMain.handle('mapPool:save', async (_, settings) => {
  try {
    MapPool.writeSettings(paths.dataDir(), settings);
    return { success: true, ...(await resolveMapPool()) };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// =============================================================================
// IPC Handlers - Round generator
// =============================================================================
ipcMain.handle('rounds:generate', async (_, opts) => {
  try {
    // Generated configs follow the configured map pool for the chosen
    // gamemode (Active Duty / Wingman, or the user's custom list) unless
    // the caller supplied one explicitly.
    const withPool = { ...(opts || {}) };
    if (!Array.isArray(withPool.mapPool)) {
      const resolved = await resolveMapPool();
      withPool.mapPool = withPool.format === 'wingman'
        ? resolved.effectiveWingman
        : resolved.effective;
    }
    const result = RoundGenerator.generate(paths.dataDir(), withPool);
    // Optional distribution: spread the new configs across the given
    // servers' queues round-robin, in pairing order.
    if (opts && Array.isArray(opts.enqueueInstances) && opts.enqueueInstances.length > 0 && result.created.length > 0) {
      const insts = opts.enqueueInstances;
      const queues = getQueues();
      result.created.forEach((c, i) => {
        const inst = insts[i % insts.length];
        queues[inst] = queues[inst] || [];
        queues[inst].push({
          filename: c.filename, team1: c.team1, team2: c.team2,
          numMaps: c.numMaps, addedAt: Date.now()
        });
        c.instance = inst;
      });
      config.set('matchQueue', queues);
      queuePush();
    }
    return { success: true, ...result };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('match:getLoadedAll', async () => {
  const stored = getLoadedMatches();
  const result = {};
  for (const inst of config.listInstances()) {
    const live = await probeMatchZyStatus(inst);
    const entry = stored[inst] ? { ...stored[inst] } : null;

    if (entry && live) {
      entry.phase = live.phase;
      entry.team1Score = live.team1Score;
      entry.team2Score = live.team2Score;
      // If matchid disagrees, surface it so the UI can flag drift.
      if (live.matchid != null && String(live.matchid) !== String(entry.matchid)) {
        entry.mismatch = true;
        entry.liveMatchid = live.matchid;
      }
    } else if (entry && !live) {
      // RCON unavailable — fall back to the event-derived snapshot.
      const ev = dispatcher.liveState(inst);
      if (ev && String(ev.matchid) === String(entry.matchid)) {
        if (ev.phase) entry.phase = ev.phase;
        if (ev.team1Score != null) entry.team1Score = ev.team1Score;
        if (ev.team2Score != null) entry.team2Score = ev.team2Score;
      }
    } else if (!entry && live && live.matchid != null) {
      // Match was loaded outside the dashboard — show what we can probe.
      result[inst] = {
        external: true,
        matchid: live.matchid,
        team1: live.team1 || 'Team 1',
        team2: live.team2 || 'Team 2',
        phase: live.phase,
        team1Score: live.team1Score,
        team2Score: live.team2Score,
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

// Admin actions runnable from the server-card match panel. Whitelisted here
// so the renderer can only trigger known MatchZy commands; auto-connects RCON
// so the panel works without visiting the RCON page first.
const ADMIN_COMMANDS = {
  forceready: 'css_forceready',
  start: 'css_start',
  skipveto: 'css_skipveto',
  knife: 'css_roundknife',
  playout: 'css_playout',
  pause: 'css_forcepause',
  unpause: 'css_forceunpause',
  prac: 'css_prac',
  exitprac: 'css_exitprac'
};

ipcMain.handle('match:adminCommand', async (_, instance, action, arg) => {
  try {
    let command;
    if (action === 'restore') {
      const round = parseInt(arg, 10);
      if (!Number.isFinite(round) || round < 0) {
        return { success: false, error: 'Restore needs a round number' };
      }
      command = `css_restore ${round}`;
    } else {
      command = ADMIN_COMMANDS[action];
      if (!command) return { success: false, error: `Unknown admin action: ${action}` };
    }

    const conn = await ensureRconConnected(instance);
    if (!conn.success) return conn;

    const response = await rconClients[instance].exec(command);
    return { success: true, response, command };
  } catch (err) {
    return { success: false, error: err.message };
  }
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
async function loadMatchOnInstance(instance, filename) {
  try {
    instance = requireInstance(instance);
    if (instance == null) return { success: false, error: 'Unknown server instance' };
    if (!isSafeMatchFilename(filename)) return { success: false, error: 'Invalid match filename' };
    const serverDir = config.get('serverDir');
    if (!serverDir) return { success: false, error: 'Server directory not configured' };

    const srcFile = path.join(paths.dataDir(), 'get5', filename);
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
    const matchId = MatchManager.coerceMatchId(issueMatchId());
    matchData.matchid = matchId;
    const destFile = path.join(serverDir, 'game', 'csgo', 'get5', filename);
    fs.writeFileSync(destFile, JSON.stringify(matchData, null, 2), 'utf8');

    // 3.5) Point MatchZy demo recording at the per-instance folder the Demos
    //    page watches (default is csgo/MatchZy/). Server-console-only setting,
    //    and RCON counts as console. Best effort: if it doesn't stick, MatchZy
    //    falls back to MatchZy/, which the Demos page also scans.
    try { await rconClients[instance].exec(`matchzy_demo_path demos/server${instance}/`); } catch { /* ignore */ }

    // 3.6) Wire MatchZy's get5-compatible event system to the local receiver
    //    so the scoreboard, event feed, and external forwarder get live
    //    events. The receiver is started on demand and rejects any POST
    //    that doesn't carry the shared header secret.
    try {
      await ensureWebhookStarted();
      if (webhookServer.isRunning()) {
        const wport = webhookServer.port;
        await rconClients[instance].exec(`matchzy_remote_log_url "http://127.0.0.1:${wport}/events"`);
        await rconClients[instance].exec('matchzy_remote_log_header_key "X-Dashboard-Key"');
        await rconClients[instance].exec(`matchzy_remote_log_header_value "${getWebhookSecret()}"`);
      }
    } catch { /* events are best effort — the match load itself continues */ }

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
}

ipcMain.handle('match:loadOnServer', async (_, instance, filename) => {
  return loadMatchOnInstance(instance, filename);
});

// Start a stopped server, wait for RCON to come up (CS2 boot takes a while),
// then run the normal orchestrated match load.
ipcMain.handle('match:startServerAndLoad', async (_, instance, filename) => {
  try {
    const status = await serverManager.getStatus(instance);
    if (!status.running) {
      await serverManager.start(instance);
      clearLoadedMatch(instance);
      setDesiredRunning(instance, true);
      delete crashNotified[instance];
    }

    // Poll for RCON: up to 40 attempts x 3s (~2 minutes).
    let connected = false;
    for (let i = 0; i < 40; i++) {
      const conn = await ensureRconConnected(instance);
      if (conn.success) { connected = true; break; }
      await new Promise(r => setTimeout(r, 3000));
    }
    if (!connected) {
      return {
        success: false,
        error: `Server ${instance} started but RCON was not reachable within 2 minutes. Wait for it to finish booting, then load the match again.`
      };
    }

    return loadMatchOnInstance(instance, filename);
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// =============================================================================
// IPC Handlers - Roster helpers
// =============================================================================
// List human players connected to a server as { steamid64, name, ping }.
// Prefers CS2's `status_json`; falls back to parsing steam3 ids from `status`.
// Assumes RCON is already connected (callers go through ensureRconConnected).
async function getConnectedPlayers(instance) {
  const sid64Re = /^7656119\d{10}$/;

  try {
    const raw = await rconClients[instance].exec('status_json');
    const jsonMatch = raw && raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      // steamid64 arrives as a JSON number > 2^53 — quote it before parsing
      // or the low digits get rounded off.
      const safe = jsonMatch[0].replace(/"(steamid64|xuid)"\s*:\s*(\d+)/g, '"$1":"$2"');
      const data = JSON.parse(safe);
      const clients = (data.server && data.server.clients) || data.clients || [];
      if (Array.isArray(clients)) {
        const players = clients
          .filter(c => !c.bot)
          .map(c => ({
            steamid64: String(c.steamid64 || c.xuid || ''),
            name: c.name || '',
            ping: c.ping != null ? c.ping : null
          }))
          .filter(p => sid64Re.test(p.steamid64));
        if (players.length > 0) return players;
      }
    }
  } catch { /* fall through to text `status` */ }

  const raw = await rconClients[instance].exec('status');
  const players = [];
  for (const line of (raw || '').split('\n')) {
    if (/\bBOT\b/.test(line)) continue;
    const idMatch = line.match(/\[U:1:(\d+)\]/);
    if (!idMatch) continue;
    const nameMatch = line.match(/'([^']+)'/);
    players.push({
      // steam3 account id -> SteamID64 (needs BigInt: base is > 2^53)
      steamid64: (76561197960265728n + BigInt(idMatch[1])).toString(),
      name: nameMatch ? nameMatch[1] : '',
      ping: null
    });
  }
  return players;
}

ipcMain.handle('roster:getConnected', async (_, instance) => {
  try {
    const conn = await ensureRconConnected(instance);
    if (!conn.success) return { success: false, error: conn.error };
    return { success: true, players: await getConnectedPlayers(instance) };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// =============================================================================
// IPC Handlers - Scoreboard (RCON polling + webhook events)
// =============================================================================
// One-shot snapshot for the scoreboard page: MatchZy state (get5_status),
// the dashboard's stored loaded-match info, and the raw `status` output.
// Auto-connects RCON so the page works without visiting the RCON console.
ipcMain.handle('scoreboard:getMatch', async (_, instance) => {
  try {
    const conn = await ensureRconConnected(instance);
    if (!conn.success) return { success: false, error: conn.error };

    const live = await probeMatchZyStatus(instance);

    let statusRaw = null;
    try {
      statusRaw = await rconClients[instance].exec('status');
    } catch { /* keep null; MatchZy data may still be usable */ }

    let players = [];
    try {
      players = await getConnectedPlayers(instance);
    } catch { /* roster is optional — scores still render */ }

    // Expected rosters from the loaded match config, for check-in display:
    // who is supposed to show up vs who is actually connected.
    const stored = getLoadedMatches()[instance] || null;
    let expected = null;
    if (stored && stored.filename && !stored.external) {
      const cfg = MatchManager.loadConfig(paths.dataDir(), stored.filename);
      if (cfg.success && cfg.data) {
        const teamRoster = (team) => {
          if (!team || !team.players || typeof team.players !== 'object') return null;
          return {
            name: team.name || '',
            players: Object.entries(team.players).map(([steamid64, name]) => ({
              steamid64: String(steamid64),
              name: String(name || '')
            }))
          };
        };
        const t1 = teamRoster(cfg.data.team1);
        const t2 = teamRoster(cfg.data.team2);
        if (t1 || t2) expected = { team1: t1, team2: t2 };
      }
    }

    return { success: true, live, stored, statusRaw, players, expected };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// =============================================================================
// IPC Handlers - GOTV controls
// =============================================================================
// Whitelisted like ADMIN_COMMANDS — the renderer can only trigger known
// tv_* commands, never free-form console input.
ipcMain.handle('gotv:command', async (_, instance, action, arg) => {
  try {
    let command;
    if (action === 'status') {
      command = 'tv_status';
    } else if (action === 'delay') {
      const delay = parseInt(arg, 10);
      if (!Number.isFinite(delay) || delay < 0 || delay > 600) {
        return { success: false, error: 'GOTV delay must be 0–600 seconds' };
      }
      command = `tv_delay ${delay}`;
    } else {
      return { success: false, error: `Unknown GOTV action: ${action}` };
    }
    const conn = await ensureRconConnected(instance);
    if (!conn.success) return conn;
    const response = await rconClients[instance].exec(command);
    return { success: true, response, command };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('webhook:getEvents', () => {
  return webhookServer.getRecentEvents();
});

ipcMain.handle('webhook:start', async () => {
  const res = await ensureWebhookStarted();
  return res.success ? { success: true, port: res.port } : res;
});

ipcMain.handle('webhook:stop', async () => {
  webhookServer.stop();
  return { success: true };
});

ipcMain.handle('webhook:isRunning', () => {
  return webhookServer.isRunning();
});

// Fire a fabricated event through the external forwarder so its wiring can
// be verified without playing a match.
ipcMain.handle('webhook:sendTest', async () => {
  return notifier.sendTest();
});

// =============================================================================
// IPC Handlers - Match history
// =============================================================================
ipcMain.handle('history:list', () => {
  return historyStore.list();
});

ipcMain.handle('history:load', (_, matchid) => {
  return historyStore.load(matchid);
});

// =============================================================================
// IPC Handlers - Stats (computed from the per-match event history)
// =============================================================================
ipcMain.handle('stats:list', async () => {
  try {
    const series = historyStore.list().map(s => {
      // A series has stats when any of its events carries a player array —
      // computing lazily here keeps the list fast enough at local scale.
      const stats = StatsReader.computeSeriesStats(historyStore.readEvents(s.matchid));
      return stats ? {
        matchid: s.matchid,
        startedAt: s.startedAt,
        complete: s.complete,
        team1: s.team1,
        team2: s.team2,
        team1SeriesScore: s.team1SeriesScore,
        team2SeriesScore: s.team2SeriesScore,
        mapsWithStats: stats.mapsPlayed
      } : null;
    }).filter(Boolean);
    return { success: true, series };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('stats:load', async (_, matchid) => {
  try {
    const events = historyStore.readEvents(matchid);
    if (events.length === 0) return { success: false, error: 'No history recorded for that match' };
    const stats = StatsReader.computeSeriesStats(events);
    if (!stats) return { success: false, error: 'No player stats in that match’s events (older MatchZy build?)' };
    return { success: true, stats };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('stats:player', async (_, steamid) => {
  try {
    if (!/^7656119\d{10}$/.test(String(steamid))) {
      return { success: false, error: 'Not a SteamID64' };
    }
    const all = historyStore.list().map(s => {
      const stats = StatsReader.computeSeriesStats(historyStore.readEvents(s.matchid));
      return stats ? { ...stats, matchid: s.matchid } : null;
    });
    const player = StatsReader.aggregatePlayer(steamid, all);
    if (!player) return { success: false, error: 'No recorded matches for that player' };
    return { success: true, player };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// =============================================================================
// IPC Handlers - Logs
// =============================================================================
ipcMain.handle('logs:start', async (_, instance) => {
  instance = requireInstance(instance);
  if (instance == null) return { success: false, error: 'Unknown server instance' };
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
  instance = requireInstance(instance);
  const serverDir = config.get('serverDir');
  if (!serverDir || instance == null) return [];
  return DemoManager.listDemos(serverDir, instance);
});

ipcMain.handle('demos:delete', async (_, filepath) => {
  // The renderer sends the absolute path it got from demos:list — re-verify
  // it points at a .dem inside one of the known demo directories before
  // anything is unlinked.
  const serverDir = config.get('serverDir');
  if (!serverDir) return { success: false, error: 'Server directory not configured' };
  const resolved = path.resolve(String(filepath || ''));
  const csgoDir = path.resolve(path.join(serverDir, 'game', 'csgo'));
  const allowedRoots = ['demos', 'MatchZy', 'replays'].map(d => path.join(csgoDir, d) + path.sep);
  const inAllowed = allowedRoots.some(root => resolved.startsWith(root));
  if (!inAllowed || !resolved.toLowerCase().endsWith('.dem')) {
    return { success: false, error: 'Refusing to delete: not a demo file inside the demo folders' };
  }
  return DemoManager.deleteDemo(resolved);
});

ipcMain.handle('demos:openFolder', async (_, instance) => {
  instance = requireInstance(instance);
  if (instance == null) return { success: false, error: 'Unknown server instance' };
  const serverDir = config.get('serverDir');
  if (!serverDir) return { success: false, error: 'Server directory not configured' };
  const { shell } = require('electron');
  const err = await shell.openPath(path.join(serverDir, 'game', 'csgo', 'demos', `server${instance}`));
  return err ? { success: false, error: err } : { success: true };
});

// =============================================================================
// IPC Handlers - Round backups (replay any past round)
// =============================================================================
ipcMain.handle('backups:list', () => {
  const serverDir = config.get('serverDir');
  if (!serverDir) return [];
  return BackupManager.listBackups(serverDir);
});

ipcMain.handle('backups:restore', async (_, instance, filename) => {
  try {
    // Only pass through filenames matching MatchZy's backup naming — the
    // renderer can't smuggle arbitrary console input into the command.
    if (!BackupManager.isBackupFilename(filename)) {
      return { success: false, error: `Not a MatchZy backup file: ${filename}` };
    }
    const conn = await ensureRconConnected(instance);
    if (!conn.success) return conn;

    // Recording restarts after a restore — make sure demos land in the
    // per-instance folder first (best effort, see loadMatchOnInstance).
    try { await rconClients[instance].exec(`matchzy_demo_path demos/server${instance}/`); } catch { /* ignore */ }

    const response = await rconClients[instance].exec(`matchzy_loadbackup ${filename}`);
    return { success: true, response };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('backups:openFolder', async () => {
  const serverDir = config.get('serverDir');
  if (!serverDir) return { success: false, error: 'Server directory not configured' };
  const { shell } = require('electron');
  const err = await shell.openPath(path.join(serverDir, 'game', 'csgo', 'MatchZyDataBackup'));
  return err ? { success: false, error: err } : { success: true };
});

// =============================================================================
// IPC Handlers - System Monitor
// =============================================================================
ipcMain.handle('monitor:getUsage', async () => {
  const pids = [];
  for (const inst of config.listInstances()) {
    const status = await serverManager.getStatus(inst);
    if (status.running && status.pid) pids.push({ instance: inst, pid: status.pid });
  }
  return systemMonitor.getUsage(pids);
});

// =============================================================================
// IPC Handlers - Health Checks
// =============================================================================
function healthParams() {
  const repoDir = paths.dataDir();
  let steamcmdDir = path.join(require('os').homedir(), 'steamcmd');
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(repoDir, 'config.json'), 'utf8'));
    if (cfg.install && cfg.install.steamcmdDir) steamcmdDir = cfg.install.steamcmdDir;
  } catch { /* config check itself reports this */ }
  return {
    repoDir,
    serverDir: config.get('serverDir'),
    steamcmdDir,
    instances: config.listInstances().map((inst) => ({
      instance: inst,
      port: config.get(`server${inst}Port`)
    }))
  };
}

ipcMain.handle('health:run', async () => {
  try {
    return { success: true, checks: HealthCheck.runAll(healthParams()) };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('health:fix', async (_, id) => {
  const params = healthParams();
  if (id === 'gameinfo') return HealthCheck.fixGameinfo(params.serverDir);
  if (id === 'config') return HealthCheck.fixConfig(params.repoDir, paths.assetsDir());
  if (id === 'firewall') {
    const cs2Exe = path.join(params.serverDir || '', 'game', 'bin', 'win64', 'cs2.exe');
    return HealthCheck.fixFirewall(cs2Exe);
  }
  return { success: false, error: `No automated fix for check: ${id}` };
});

// =============================================================================
// IPC Handlers - Admins (roles)
// =============================================================================
ipcMain.handle('admins:list', () => ConfigStore.readAdmins(paths.dataDir()));

// Save the whole admins array to config.json, regenerate the deployed admin
// files, and best-effort reload them on running servers so changes apply
// without a restart.
ipcMain.handle('admins:save', async (_, admins) => {
  try {
    const clean = (Array.isArray(admins) ? admins : []).map(a => ({
      steamId: String(a.steamId || '').trim(),
      flags: String(a.flags || '').trim() || 'z',
      immunity: parseInt(a.immunity, 10) || 0,
      comment: String(a.comment || '').trim()
    }));
    ConfigStore.writeAdmins(paths.dataDir(), clean);

    let deployed = false;
    const reloaded = [];
    const serverDir = config.get('serverDir');
    if (serverDir && fs.existsSync(path.join(serverDir, 'game', 'csgo'))) {
      serverManager.deployAdmins(serverDir);
      deployed = true;
      for (const inst of config.listInstances()) {
        try {
          const status = await serverManager.getStatus(inst);
          if (!status.running) continue;
          const conn = await ensureRconConnected(inst);
          if (!conn.success) continue;
          await rconClients[inst].exec('css_reload_admins');
          reloaded.push(inst);
        } catch { /* best effort — files are picked up on next start anyway */ }
      }
    }
    return { success: true, deployed, reloaded };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// =============================================================================
// IPC Handlers - Match rules (managed MatchZy ruleset)
// =============================================================================
ipcMain.handle('rules:get', () => {
  return {
    rules: RulesManager.readRules(paths.dataDir()),
    presets: Object.fromEntries(
      Object.entries(RulesManager.PRESETS).map(([id, p]) => [id, { label: p.label, values: p.values }])
    )
  };
});

ipcMain.handle('rules:save', async (_, rules) => {
  try {
    const clean = RulesManager.writeRules(paths.dataDir(), rules);

    // Same live-apply pattern as admins: rewrite the managed files and have
    // running servers re-exec them. Pause rules land at the next going-live.
    let deployed = false;
    const reloaded = [];
    const serverDir = config.get('serverDir');
    if (serverDir && fs.existsSync(path.join(serverDir, 'game', 'csgo'))) {
      serverManager.deployRules(serverDir);
      deployed = true;
      for (const inst of config.listInstances()) {
        try {
          const status = await serverManager.getStatus(inst);
          if (!status.running) continue;
          const conn = await ensureRconConnected(inst);
          if (!conn.success) continue;
          await rconClients[inst].exec('exec MatchZy/config.cfg');
          reloaded.push(inst);
        } catch { /* best effort — files apply on next start anyway */ }
      }
    }
    return { success: true, rules: clean, deployed, reloaded };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// =============================================================================
// IPC Handlers - Setup Wizard
// =============================================================================
ipcMain.handle('wizard:checkServerDir', (_, dir) => {
  try {
    if (!dir) return { exists: false, hasCs2: false };
    return {
      exists: fs.existsSync(dir),
      hasCs2: fs.existsSync(path.join(dir, 'game', 'bin', 'win64', 'cs2.exe'))
    };
  } catch {
    return { exists: false, hasCs2: false };
  }
});

ipcMain.handle('wizard:checkPort', (_, port) => HealthCheck.checkPort(port));

// Write all wizard-collected settings in one go: flat settings through the
// ConfigStore (config.json), plus the head-admin entry directly in the
// admins array.
ipcMain.handle('wizard:apply', async (_, data) => {
  try {
    for (const [key, value] of Object.entries(data.settings || {})) {
      config.set(key, value);
    }
    if (data.adminSteamId) {
      ConfigStore.applyHeadAdmin(paths.dataDir(), data.adminSteamId, data.adminName);
    }
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// =============================================================================
// IPC Handlers - Installer
// =============================================================================
installer.on('log', (entry) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('installer:log', entry);
  }
});

function installerParams() {
  const repoDir = paths.dataDir();
  let install = {};
  try {
    install = JSON.parse(fs.readFileSync(path.join(repoDir, 'config.json'), 'utf8')).install || {};
  } catch { /* defaults below */ }
  return {
    repoDir,
    steamcmdDir: install.steamcmdDir || path.join(os.homedir(), 'steamcmd'),
    serverDir: config.get('serverDir') || path.join(os.homedir(), 'cs2-server'),
    versions: {
      metamodVersion: install.metamodVersion || '2.0',
      metamodBuild: install.metamodBuild || '1401',
      cssVersion: install.counterStrikeSharpVersion || '1.0.371',
      matchzyVersion: install.matchzyVersion || '0.8.15'
    }
  };
}

// =============================================================================
// IPC Handlers - Addon Version Checks
// =============================================================================
ipcMain.handle('versions:pinned', () => {
  const v = installerParams().versions;
  return {
    metamodVersion: v.metamodVersion,
    metamodBuild: v.metamodBuild,
    cssVersion: v.cssVersion,
    matchzyVersion: v.matchzyVersion,
    cs2Installed: VersionCheck.readCs2Installed(config.get('serverDir'))
  };
});

ipcMain.handle('versions:check', async () => {
  try {
    const v = installerParams().versions;
    const results = await VersionCheck.checkAll(v, config.get('serverDir'));
    return { success: true, results };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('versions:apply', (_, versions) => {
  try {
    ConfigStore.updateInstallVersions(paths.dataDir(), versions);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('installer:run', async (_, task) => {
  const params = installerParams();
  // If no server dir was configured, the install defines it — persist so the
  // whole dashboard (and the scripts) pick it up.
  if (!config.get('serverDir') && (task === 'full' || task === 'cs2')) {
    try { config.set('serverDir', params.serverDir); } catch { /* surfaced by install log */ }
  }
  params.deploy = () => serverManager._deployConfigs(params.serverDir);
  return installer.run(task, params);
});

ipcMain.handle('installer:cancel', () => {
  installer.cancel();
  return { success: true };
});

ipcMain.handle('installer:isRunning', () => installer.isRunning());

// =============================================================================
// IPC Handlers - Data path helper
// =============================================================================
// Where config.json / get5 configs live: repo root in dev, userData packaged.
ipcMain.handle('app:getRepoDir', () => paths.dataDir());

// One-time notice after a release-tied config.json reset: returns the backup
// path once, then clears it so the toast only ever shows on the first launch.
ipcMain.handle('app:consumeConfigResetNotice', () => {
  const notice = config.get('configResetNotice');
  if (notice) config.set('configResetNotice', '');
  return notice || null;
});

ipcMain.handle('app:openDataDir', () => {
  const { shell } = require('electron');
  shell.openPath(paths.dataDir());
  return { success: true };
});

// Best-guess LAN IPv4 for building player connect strings. The server binds
// all interfaces; players on the LAN connect to this machine's address.
ipcMain.handle('app:getLanIp', () => {
  for (const addrs of Object.values(os.networkInterfaces())) {
    for (const a of addrs || []) {
      if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) {
        return a.address;
      }
    }
  }
  return '127.0.0.1';
});

// =============================================================================
// IPC Handlers - Config export / import
// =============================================================================
// One JSON bundle carrying config.json + the team library, so a tournament
// admin can set up one machine and clone the setup onto another.
ipcMain.handle('app:exportConfig', async () => {
  try {
    // The bundle carries every secret in config.json verbatim (that's what
    // makes it a clone-able setup) — make sure the user knows before they
    // hand the file to someone.
    const warn = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      buttons: ['Export anyway', 'Cancel'],
      defaultId: 0,
      cancelId: 1,
      title: 'Export dashboard config',
      message: 'The export contains credentials in plain text',
      detail: 'RCON passwords, server passwords, and GSLT tokens are included verbatim so the setup can be cloned onto another machine. Only share the file with people who should have those credentials.'
    });
    if (warn.response !== 0) return { success: false, canceled: true };

    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export dashboard config',
      defaultPath: 'cs2-dashboard-config.json',
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (result.canceled || !result.filePath) return { success: false, canceled: true };

    const bundle = {
      _comment: 'CS2 Tournament Dashboard config export — import via Settings',
      exportedAt: new Date().toISOString(),
      dashboardVersion: app.getVersion(),
      config: JSON.parse(fs.readFileSync(path.join(paths.dataDir(), 'config.json'), 'utf8')),
      teams: TeamManager.readTeams(paths.dataDir())
    };
    fs.writeFileSync(result.filePath, JSON.stringify(bundle, null, 2) + '\n', 'utf8');
    return { success: true, path: result.filePath };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('app:importConfig', async () => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Import dashboard config',
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile']
    });
    if (result.canceled || !result.filePaths[0]) return { success: false, canceled: true };

    const bundle = JSON.parse(fs.readFileSync(result.filePaths[0], 'utf8'));
    if (!bundle || typeof bundle !== 'object' || (!bundle.config && !bundle.teams)) {
      return { success: false, error: 'Not a dashboard config export (no "config" or "teams" section)' };
    }
    if (bundle.config && typeof bundle.config === 'object') {
      fs.writeFileSync(
        path.join(paths.dataDir(), 'config.json'),
        JSON.stringify(bundle.config, null, 2) + '\n',
        'utf8'
      );
    }
    if (bundle.teams && typeof bundle.teams === 'object') {
      TeamManager.writeTeams(paths.dataDir(), bundle.teams);
    }
    return { success: true, imported: { config: !!bundle.config, teams: !!bundle.teams } };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// =============================================================================
// IPC Handlers - Dashboard updates
// =============================================================================
ipcMain.handle('update:state', () => ({ ...updateState, current: app.getVersion() }));

ipcMain.handle('update:check', async () => {
  const current = app.getVersion();
  // NSIS install: electron-updater checks AND downloads in the background.
  if (autoUpdater) {
    try {
      const res = await autoUpdater.checkForUpdates();
      const latest = res && res.updateInfo ? res.updateInfo.version : null;
      return {
        success: true,
        mode: 'auto',
        current,
        latest,
        updateAvailable: latest ? VersionCheck.compareVersions(latest, current) > 0 : false
      };
    } catch (err) {
      return { success: false, mode: 'auto', current, error: err.message };
    }
  }
  // Portable exe / dev run: compare against the latest release tag only.
  const mode = app.isPackaged ? 'manual' : 'dev';
  try {
    const rel = await VersionCheck.latestDashboard();
    return {
      success: true,
      mode,
      current,
      latest: rel.version,
      url: rel.url,
      updateAvailable: VersionCheck.compareVersions(rel.version, current) > 0
    };
  } catch (err) {
    return { success: false, mode, current, error: err.message };
  }
});

ipcMain.handle('update:install', () => {
  if (autoUpdater && updateState.status === 'downloaded') {
    autoUpdater.quitAndInstall();
    return { success: true };
  }
  return { success: false, error: 'No downloaded update to install' };
});

ipcMain.handle('update:openReleasePage', () => {
  const { shell } = require('electron');
  shell.openExternal(VersionCheck.dashboardReleasesUrl());
  return { success: true };
});

ipcMain.handle('app:getVersion', () => app.getVersion());
