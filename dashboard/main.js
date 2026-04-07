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
      const match = line.match(/TCP\s+([\d.]+):(\d+)/);
      if (match && parseInt(match[2]) === port) {
        return match[1];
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
    return { success: true, pid };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('server:stop', async (_, instance) => {
  try {
    await serverManager.stop(instance);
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
    const port = instance === 1 ? config.get('server1Port') || 27015 : config.get('server2Port') || 27025;
    const password = instance === 1 ? config.get('server1Rcon') || '' : config.get('server2Rcon') || '';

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

ipcMain.handle('match:loadOnServer', async (_, instance, filename) => {
  try {
    if (!rconClients[instance] || !rconClients[instance].isConnected()) {
      return { success: false, error: 'RCON not connected to server ' + instance };
    }

    // Read the match config, assign a unique matchid, write to server directory
    const repoDir = path.join(__dirname, '..');
    const srcFile = path.join(repoDir, 'get5', filename);
    const matchData = JSON.parse(fs.readFileSync(srcFile, 'utf8'));

    const matchId = nextMatchId++;
    matchData.matchid = matchId;

    // Write to server's csgo/get5/ so matchzy_loadmatch can find it
    const serverDir = config.get('serverDir');
    if (!serverDir) {
      return { success: false, error: 'Server directory not configured' };
    }
    const destFile = path.join(serverDir, 'game', 'csgo', 'get5', filename);
    fs.writeFileSync(destFile, JSON.stringify(matchData, null, 2), 'utf8');

    const response = await rconClients[instance].exec(`matchzy_loadmatch get5/${filename}`);
    return { success: true, response, matchId };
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
  const port = config.get('webhookPort') || 27080;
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
