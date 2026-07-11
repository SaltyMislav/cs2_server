const { EventEmitter } = require('events');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const https = require('https');
const os = require('os');
const HealthCheck = require('./health-check');

const STEAMCMD_URL = 'https://steamcdn-a.akamaihd.net/client/installer/steamcmd.zip';

// Dashboard-driven installer mirroring scripts/install.ps1: SteamCMD, CS2
// dedicated server, Metamod, CounterStrikeSharp, MatchZy, gameinfo.gi patch,
// config deploy. Emits 'log' { line, kind } for live UI streaming. One job at
// a time; cancel() kills the active child process / download.
class Installer extends EventEmitter {
  constructor() {
    super();
    this._running = false;
    this._cancelled = false;
    this._currentChild = null;
    this._currentRequest = null;
  }

  isRunning() {
    return this._running;
  }

  log(line, kind = 'info') {
    this.emit('log', { line, kind });
  }

  cancel() {
    this._cancelled = true;
    if (this._currentChild) {
      try { this._currentChild.kill(); } catch { /* already gone */ }
    }
    if (this._currentRequest) {
      try { this._currentRequest.destroy(new Error('Cancelled')); } catch { /* ok */ }
    }
  }

  _checkCancel() {
    if (this._cancelled) throw new Error('Cancelled');
  }

  /**
   * @param {'full'|'cs2'|'plugins'} task
   * @param {object} params { steamcmdDir, serverDir, versions, deploy() }
   */
  async run(task, params) {
    if (this._running) return { success: false, error: 'An install job is already running' };
    if (process.platform !== 'win32') {
      return { success: false, error: 'The dashboard installer is Windows-only — use scripts/install.sh on Linux' };
    }
    this._running = true;
    this._cancelled = false;
    try {
      if (task === 'full') {
        await this.ensureSteamCmd(params);
        await this.installCs2(params);
        await this.installPlugins(params);
        await this.deployConfigs(params);
      } else if (task === 'cs2') {
        await this.ensureSteamCmd(params);
        await this.installCs2(params);
        // CS2 updates strip the Metamod entry — restore it if the plugins
        // are already installed.
        this.repatchGameinfo(params);
        await this.deployConfigs(params);
      } else if (task === 'plugins') {
        await this.installPlugins(params);
      } else {
        throw new Error(`Unknown install task: ${task}`);
      }
      this.log('All done.', 'success');
      return { success: true };
    } catch (err) {
      const msg = this._cancelled ? 'Cancelled' : err.message;
      this.log(`FAILED: ${msg}`, 'error');
      return { success: false, error: msg };
    } finally {
      this._running = false;
      this._currentChild = null;
      this._currentRequest = null;
    }
  }

  // ---------------------------------------------------------------------------
  // Steps
  // ---------------------------------------------------------------------------
  async ensureSteamCmd({ steamcmdDir }) {
    const exe = path.join(steamcmdDir, 'steamcmd.exe');
    if (fs.existsSync(exe)) {
      this.log(`SteamCMD present: ${exe}`);
      return;
    }
    this.log(`Installing SteamCMD to ${steamcmdDir}...`);
    fs.mkdirSync(steamcmdDir, { recursive: true });
    const zip = path.join(os.tmpdir(), 'steamcmd.zip');
    await this.download(STEAMCMD_URL, zip, 'SteamCMD');
    await this.extractZip(zip, steamcmdDir);
    fs.rmSync(zip, { force: true });
    if (!fs.existsSync(exe)) throw new Error('steamcmd.exe missing after extraction');
    this.log('SteamCMD installed.', 'success');
  }

  async installCs2({ steamcmdDir, serverDir }) {
    this._checkCancel();
    const exe = path.join(steamcmdDir, 'steamcmd.exe');
    if (!fs.existsSync(exe)) throw new Error(`SteamCMD not found at ${exe}`);

    this.log(`Installing/updating CS2 Dedicated Server to ${serverDir}...`);
    this.log('First install downloads ~35 GB — leave this running.', 'system');

    let sawSuccess = false;
    const stopProgress = this._startCs2Progress(serverDir);
    let code;
    try {
      code = await this.runProcess(exe, [
        '+force_install_dir', serverDir,
        '+login', 'anonymous',
        '+app_update', '730', 'validate',
        '+quit'
      ], (line) => {
        if (/Success! App '730' fully installed/i.test(line)) sawSuccess = true;
      });
    } finally {
      stopProgress();
    }

    this._checkCancel();
    const csgoDir = path.join(serverDir, 'game', 'csgo');
    if (!sawSuccess && code !== 0 && !fs.existsSync(csgoDir)) {
      throw new Error(`steamcmd exited with code ${code} and ${csgoDir} does not exist`);
    }
    if (!fs.existsSync(csgoDir)) {
      throw new Error(`CS2 install did not produce ${csgoDir}`);
    }
    if (!sawSuccess && code !== 0) {
      // steamcmd exit codes are unreliable (self-update restarts etc.)
      this.log(`steamcmd exited with code ${code}, but the install directory looks valid — continuing.`, 'system');
    }
    this.log('CS2 Dedicated Server installed/updated.', 'success');
  }

  // steamcmd fully buffers stdout when it writes to a pipe, so its progress
  // lines reach us in multi-minute bursts. Steam keeps the appmanifest on
  // disk current though — poll it and emit synthetic progress lines.
  _startCs2Progress(serverDir) {
    const manifest = path.join(serverDir, 'steamapps', 'appmanifest_730.acf');
    const readField = (text, name) => {
      const m = text.match(new RegExp(`"${name}"\\s+"(\\d+)"`));
      return m ? Number(m[1]) : 0;
    };
    const gb = (n) => (n / 1073741824).toFixed(1);
    let last = '';
    const timer = setInterval(() => {
      let text;
      try { text = fs.readFileSync(manifest, 'utf8'); } catch { return; }
      const toDownload = readField(text, 'BytesToDownload');
      const downloaded = readField(text, 'BytesDownloaded');
      const toStage = readField(text, 'BytesToStage');
      const staged = readField(text, 'BytesStaged');
      let line = null;
      if (toDownload > 0 && downloaded < toDownload) {
        line = `Downloading CS2: ${Math.floor((downloaded / toDownload) * 100)}% (${gb(downloaded)} / ${gb(toDownload)} GB)`;
      } else if (toStage > 0 && staged < toStage) {
        line = `Verifying CS2 files: ${Math.floor((staged / toStage) * 100)}% (${gb(staged)} / ${gb(toStage)} GB)`;
      }
      if (line && line !== last) {
        last = line;
        this.log(line, 'proc');
      }
    }, 2000);
    return () => clearInterval(timer);
  }

  async installPlugins({ serverDir, versions, repoDir }) {
    this._checkCancel();
    const csgoDir = path.join(serverDir, 'game', 'csgo');
    if (!fs.existsSync(csgoDir)) {
      throw new Error(`${csgoDir} not found — install CS2 first`);
    }

    const v = versions;
    const mmFile = `mmsource-${v.metamodVersion}.0-git${v.metamodBuild}-windows.zip`;
    const downloads = [
      {
        name: `Metamod:Source ${v.metamodVersion} (build ${v.metamodBuild})`,
        // GitHub mirror first; mmsdrop (the canonical dev-build host) as
        // fallback — not every build is mirrored to GitHub.
        urls: [
          `https://github.com/alliedmodders/metamod-source/releases/download/${v.metamodVersion}.0.${v.metamodBuild}/${mmFile}`,
          `https://mms.alliedmods.net/mmsdrop/${v.metamodVersion}/${mmFile}`
        ]
      },
      {
        name: `CounterStrikeSharp ${v.cssVersion}`,
        urls: [`https://github.com/roflmuffin/CounterStrikeSharp/releases/download/v${v.cssVersion}/counterstrikesharp-with-runtime-windows-${v.cssVersion}.zip`]
      },
      {
        name: `MatchZy ${v.matchzyVersion}`,
        urls: [`https://github.com/shobhit-pathak/MatchZy/releases/download/${v.matchzyVersion}/MatchZy-${v.matchzyVersion}.zip`]
      }
    ];

    for (const { name, urls } of downloads) {
      this._checkCancel();
      this.log(`Installing ${name}...`);
      const zip = path.join(os.tmpdir(), `cs2-plugin-${Date.now()}.zip`);
      await this.downloadAny(urls, zip, name);
      await this.extractZip(zip, csgoDir);
      fs.rmSync(zip, { force: true });
      this.log(`${name} installed.`, 'success');
    }

    this.repatchGameinfo({ serverDir });

    // One demos/ and logs/ folder per configured instance (default pair when
    // config.json is missing or has none).
    let instanceIds = ['1', '2'];
    try {
      const inst = JSON.parse(fs.readFileSync(path.join(repoDir, 'config.json'), 'utf8')).instances;
      const ids = Object.keys(inst || {});
      if (ids.length) instanceIds = ids;
    } catch { /* default pair */ }
    for (const id of instanceIds) {
      fs.mkdirSync(path.join(csgoDir, 'demos', `server${id}`), { recursive: true });
      fs.mkdirSync(path.join(csgoDir, 'logs', `server${id}`), { recursive: true });
    }
    this.log('Demo/log directories ready.');
  }

  repatchGameinfo({ serverDir }) {
    const result = HealthCheck.fixGameinfo(serverDir);
    if (result.success) {
      this.log(result.detail === 'Entry already present'
        ? 'Metamod entry in gameinfo.gi: already present.'
        : 'Metamod entry added to gameinfo.gi.', 'success');
    } else {
      // Not fatal: gameinfo.gi may not exist until CS2 runs once
      this.log(`gameinfo.gi not patched: ${result.error} — re-run the health check after the first server start.`, 'system');
    }
  }

  async deployConfigs({ deploy }) {
    this._checkCancel();
    if (typeof deploy !== 'function') return;
    this.log('Deploying tournament configs (cfg/, addons/, get5/, admins)...');
    deploy();
    this.log('Configs deployed.', 'success');
  }

  // ---------------------------------------------------------------------------
  // Primitives
  // ---------------------------------------------------------------------------
  runProcess(exe, args, onLine) {
    return new Promise((resolve, reject) => {
      const child = spawn(exe, args, { windowsHide: true });
      this._currentChild = child;
      let buffer = '';
      const handleChunk = (chunk) => {
        buffer += chunk.toString();
        // steamcmd uses \r for progress updates — treat them as line breaks
        const lines = buffer.split(/\r\n|\n|\r/);
        buffer = lines.pop();
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          this.log(trimmed, 'proc');
          if (onLine) onLine(trimmed);
        }
      };
      child.stdout.on('data', handleChunk);
      child.stderr.on('data', handleChunk);
      child.on('error', reject);
      child.on('close', (code) => {
        this._currentChild = null;
        if (buffer.trim()) {
          this.log(buffer.trim(), 'proc');
          if (onLine) onLine(buffer.trim());
        }
        resolve(code);
      });
    });
  }

  // Try each mirror URL in order until one succeeds.
  async downloadAny(urls, dest, label) {
    let lastError = null;
    for (const url of urls) {
      this._checkCancel();
      try {
        await this.download(url, dest, label);
        return;
      } catch (err) {
        lastError = err;
        if (this._cancelled) throw err;
        this.log(`Mirror failed (${err.message}) — trying next source...`, 'system');
      }
    }
    throw lastError || new Error(`No download sources for ${label}`);
  }

  download(url, dest, label, redirects = 0) {
    return new Promise((resolve, reject) => {
      if (redirects > 5) return reject(new Error(`Too many redirects for ${label}`));
      const req = https.get(url, (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode)) {
          res.resume();
          return resolve(this.download(res.headers.location, dest, label, redirects + 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`Download failed for ${label}: HTTP ${res.statusCode} (${url})`));
        }
        const total = parseInt(res.headers['content-length'], 10) || 0;
        let received = 0;
        let lastPct = -10;
        const out = fs.createWriteStream(dest);
        res.on('data', (chunk) => {
          received += chunk.length;
          if (total > 0) {
            const pct = Math.floor((received / total) * 100);
            if (pct >= lastPct + 10) {
              lastPct = pct;
              this.log(`Downloading ${label}: ${pct}% (${(received / 1048576).toFixed(1)} MB)`, 'proc');
            }
          }
        });
        res.pipe(out);
        out.on('finish', () => out.close(() => resolve()));
        out.on('error', (err) => {
          fs.rmSync(dest, { force: true });
          reject(err);
        });
        res.on('error', reject);
      });
      this._currentRequest = req;
      req.on('error', (err) => {
        fs.rmSync(dest, { force: true });
        reject(err);
      });
    });
  }

  async extractZip(zip, dest) {
    this._checkCancel();
    fs.mkdirSync(dest, { recursive: true });
    // bsdtar (ships with Windows 10+) extracts zips without PowerShell — the
    // Microsoft.PowerShell.Archive module is broken on some machines. Use the
    // absolute System32 path: a GNU tar earlier on PATH (e.g. Git for
    // Windows) misparses "C:\..." as a remote host. Fall back to
    // Expand-Archive via pwsh, then Windows PowerShell.
    const winTar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
    const expandCmd = `Expand-Archive -Path '${zip}' -DestinationPath '${dest}' -Force`;
    const attempts = [
      [winTar, ['-xf', zip, '-C', dest]],
      ['pwsh.exe', ['-NoProfile', '-Command', expandCmd]],
      ['powershell.exe', ['-NoProfile', '-Command', expandCmd]]
    ];
    let lastError = null;
    for (const [exe, args] of attempts) {
      try {
        const code = await this.runProcess(exe, args);
        if (code === 0) return;
        lastError = new Error(`${exe} exited with code ${code}`);
      } catch (err) {
        lastError = err; // e.g. tool not installed — try the next one
      }
      this._checkCancel();
    }
    throw new Error(`Extraction failed for ${path.basename(zip)}: ${lastError.message}`);
  }
}

module.exports = Installer;
