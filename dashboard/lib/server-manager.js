const { spawn, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const paths = require('./paths');
const RulesManager = require('./rules-manager');

function loadServerConfig() {
  const configPath = path.join(paths.dataDir(), 'config.json');
  try {
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch {
    return {};
  }
}

class ServerManager {
  constructor(config) {
    this.config = config;
  }

  // Instance ids reach file paths and taskkill — never act on one that
  // isn't in config.json.
  _valid(instance) {
    const n = parseInt(instance, 10);
    return Number.isFinite(n) && this.config.listInstances().includes(n);
  }

  async start(instance) {
    if (!this._valid(instance)) throw new Error('Unknown server instance');
    const serverDir = this.config.get('serverDir');
    if (!serverDir) throw new Error('Server directory not configured. Go to Settings first.');

    const cs2Exe = path.join(serverDir, 'game', 'bin', 'win64', 'cs2.exe');

    // Check if already running
    const status = await this.getStatus(instance);
    if (status.running) {
      throw new Error(`Server instance ${instance} is already running (PID: ${status.pid})`);
    }

    const fileConfig = loadServerConfig();
    const instConfig = (fileConfig.instances && fileConfig.instances[String(instance)]) || {};
    const serverConfig = fileConfig.server || {};

    const port = this.config.get(`server${instance}Port`) || instConfig.port;
    const tvPort = this.config.get(`server${instance}TvPort`) || instConfig.tvPort;
    const hostname = this.config.get(`server${instance}Hostname`) || instConfig.hostname;
    const rconPassword = this.config.get(`server${instance}Rcon`) || instConfig.rconPassword || '';
    const svPassword = this.config.get(`server${instance}Password`) || instConfig.svPassword || '';
    const gsltToken = this.config.get(`server${instance}Gslt`) || instConfig.gsltToken || '';
    const maxPlayers = String(serverConfig.maxPlayers || 12);
    const gameType = String(serverConfig.gameType !== undefined ? serverConfig.gameType : 0);
    const gameMode = String(serverConfig.gameMode !== undefined ? serverConfig.gameMode : 1);
    const defaultMap = serverConfig.defaultMap || 'de_dust2';
    const lanMode = serverConfig.lanMode !== undefined ? serverConfig.lanMode : true;
    const tags = serverConfig.tags || 'tournament,competitive,matchzy';

    // Deploy repo configs to server directory before starting
    this._deployConfigs(serverDir);

    // Instances added after install still need their demo/log folders
    // (MatchZy records demos into demos/serverN, the Demos page reads it).
    for (const sub of ['demos', 'logs']) {
      fs.mkdirSync(path.join(serverDir, 'game', 'csgo', sub, `server${instance}`), { recursive: true });
    }

    const args = [
      '-dedicated',
      '-console',
      '-usercon',
      '-ip', '0.0.0.0',
      '-port', String(port),
      '-maxplayers', maxPlayers,
      '+game_type', gameType,
      '+game_mode', gameMode,
      '+map', defaultMap,
      '+exec', 'server.cfg',
      '+tv_port', String(tvPort),
      '+tv_enable', '1',
      // These come AFTER +exec so they override server.cfg values
      '+hostname', hostname,
      '+rcon_password', rconPassword,
      '+sv_password', svPassword,
      '+sv_lan', lanMode ? '1' : '0',
      '+sv_tags', tags
    ];

    // GSLT logs the server into Steam's game-server network — required for
    // internet clients to connect when sv_lan is 0. LAN servers run without one.
    if (gsltToken) args.push('+sv_setsteamaccount', gsltToken);

    // Spawn cs2.exe directly — never through `cmd /c start`: cmd re-parses
    // the assembled command line, so config values (hostname, passwords,
    // tags) containing & | ^ " could break out and run as shell commands.
    // A detached spawn with ignored stdio still gets its own console window
    // on Windows, which is all `start` was providing.
    const child = spawn(cs2Exe, args, {
      detached: true,
      stdio: 'ignore',
      cwd: serverDir
    });

    child.unref();

    // Persist the PID immediately: if the server crashes (or is stopped)
    // while cs2.exe is still booting and not yet listening on its port,
    // stop() previously found nothing to kill and silently no-op'd.
    this.config.set(`server${instance}Pid`, child.pid);

    // Wait briefly, then confirm via the port — covers cs2 re-exec'ing
    // itself under a new PID during startup.
    await new Promise(resolve => setTimeout(resolve, 3000));
    const cs2Pid = this._findCs2PidByPort(port);
    this.config.set(`server${instance}Pid`, cs2Pid || child.pid);

    return cs2Pid || child.pid;
  }

  async stop(instance) {
    if (!this._valid(instance)) throw new Error('Unknown server instance');
    const status = await this.getStatus(instance);
    if (!status.running) {
      this.config.set(`server${instance}Pid`, 0);
      return;
    }

    try {
      execSync(`taskkill /PID ${status.pid} /F /T`, { stdio: 'ignore' });
    } catch {
      // Process may have already exited
    }
    this.config.set(`server${instance}Pid`, 0);
  }

  async getStatus(instance) {
    if (!this._valid(instance)) return { running: false, pid: 0, instance };
    const fileConfig = loadServerConfig();
    const instConfig = (fileConfig.instances && fileConfig.instances[String(instance)]) || {};
    const port = this.config.get(`server${instance}Port`) || instConfig.port;

    // Always try to find cs2.exe by port (most reliable)
    const pid = this._findCs2PidByPort(port);
    if (pid) {
      this.config.set(`server${instance}Pid`, pid);
      return { running: true, pid, instance };
    }

    // Fallback: check stored PID
    const storedPid = this.config.get(`server${instance}Pid`) || 0;
    if (storedPid) {
      try {
        const result = execSync(`tasklist /FI "PID eq ${storedPid}" /NH /FO CSV`, {
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'ignore']
        });
        if (result.includes(String(storedPid)) && result.toLowerCase().includes('cs2')) {
          return { running: true, pid: storedPid, instance };
        }
      } catch {
        // ignore
      }
      this.config.set(`server${instance}Pid`, 0);
    }

    return { running: false, pid: 0, instance };
  }

  /**
   * Deploy cfg/, addons/, and get5/ to the server's game/csgo/ directory.
   * Also regenerates the admin files from config.json's admins list.
   */
  _deployConfigs(serverDir) {
    const csgoDir = path.join(serverDir, 'game', 'csgo');

    // Deploy cfg/ and addons/ — read-only defaults bundled with the app
    this._copyDirRecursive(path.join(paths.assetsDir(), 'cfg'), path.join(csgoDir, 'cfg'));
    this._copyDirRecursive(path.join(paths.assetsDir(), 'addons'), path.join(csgoDir, 'addons'));

    // Deploy get5/ match configs — user data (matches, teams)
    this._copyDirRecursive(path.join(paths.dataDir(), 'get5'), path.join(csgoDir, 'get5'));

    this._deployAdmins(csgoDir);

    // Managed MatchZy ruleset (cfg/MatchZy/config.cfg + live.cfg) rendered
    // from config.json's rules section. Written after the cfg/ copy so the
    // managed files always win over any bundled defaults.
    RulesManager.deploy(csgoDir, RulesManager.readRules(paths.dataDir()));
  }

  /**
   * Re-render just the managed ruleset files — used when rules are edited in
   * the dashboard so a running server can `exec MatchZy/config.cfg` live.
   */
  deployRules(serverDir) {
    RulesManager.deploy(path.join(serverDir, 'game', 'csgo'), RulesManager.readRules(paths.dataDir()));
  }

  /**
   * Regenerate the admin files from config.json's admins array without a full
   * config deploy — used when admins are edited in the dashboard.
   */
  deployAdmins(serverDir) {
    this._deployAdmins(path.join(serverDir, 'game', 'csgo'));
  }

  /**
   * Generate all runtime admin files from config.json's admins list, matching
   * scripts/deploy_config.ps1: MatchZy admins.json + whitelist.cfg,
   * CounterStrikeSharp admins.json, and the legacy admins_simple.ini.
   * config.json is the source of truth; these files are regenerated each time.
   */
  _deployAdmins(csgoDir) {
    const fileConfig = loadServerConfig();
    const sidRe = /^7656119[89]\d{9}$/;
    const admins = (fileConfig.admins || []).filter(a => a && sidRe.test(String(a.steamId || '')));
    if (!admins.length) return;

    const matchzyDir = path.join(csgoDir, 'cfg', 'MatchZy');
    const cssConfigsDir = path.join(csgoDir, 'addons', 'counterstrikesharp', 'configs');
    const smConfigsDir = path.join(csgoDir, 'addons', 'sourcemod', 'configs');
    for (const dir of [matchzyDir, cssConfigsDir, smConfigsDir]) {
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    }

    // MatchZy only distinguishes root from generic admin.
    const cssFlag = (a) => (String(a.flags || '').includes('z') ? '@css/root' : '@css/generic');

    // MatchZy admins.json: { "<steamid64>": "<css-flag>" }
    const matchzyAdmins = {};
    for (const a of admins) matchzyAdmins[a.steamId] = cssFlag(a);
    fs.writeFileSync(path.join(matchzyDir, 'admins.json'), JSON.stringify(matchzyAdmins, null, 2) + '\n', 'utf8');

    // MatchZy whitelist.cfg: one SteamID per line
    fs.writeFileSync(path.join(matchzyDir, 'whitelist.cfg'), admins.map(a => a.steamId).join('\n') + '\n', 'utf8');

    // CounterStrikeSharp admins.json: { "<name>": { identity, immunity, flags } }
    const cssAdmins = {};
    admins.forEach((a, i) => {
      const key = a.comment ? `${a.comment} [${a.steamId}]` : `Admin${i + 1} [${a.steamId}]`;
      cssAdmins[key] = {
        identity: a.steamId,
        immunity: parseInt(a.immunity, 10) || 0,
        flags: [cssFlag(a)]
      };
    });
    fs.writeFileSync(path.join(cssConfigsDir, 'admins.json'), JSON.stringify(cssAdmins, null, 2) + '\n', 'utf8');

    // Legacy admins_simple.ini (SourceMod-style, kept for compatibility)
    const lines = ['// Auto-generated from config.json — do not edit directly', ''];
    for (const admin of admins) {
      const comment = admin.comment ? `    // ${admin.comment}` : '';
      lines.push(`"${admin.steamId}" "${admin.immunity || 0}:${admin.flags || 'z'}"${comment}`);
    }
    lines.push('');
    fs.writeFileSync(path.join(smConfigsDir, 'admins_simple.ini'), lines.join('\n'), 'utf8');
  }

  /**
   * Recursively copy a directory, creating targets as needed.
   */
  _copyDirRecursive(src, dest) {
    if (!fs.existsSync(src)) return;
    if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });

    const entries = fs.readdirSync(src, { withFileTypes: true });
    for (const entry of entries) {
      const srcPath = path.join(src, entry.name);
      const destPath = path.join(dest, entry.name);
      if (entry.isDirectory()) {
        this._copyDirRecursive(srcPath, destPath);
      } else {
        fs.copyFileSync(srcPath, destPath);
      }
    }
  }

  /**
   * Find cs2.exe PID listening on a specific port using netstat.
   */
  _findCs2PidByPort(port) {
    // Port is interpolated into a shell command — only ever pass a number.
    port = parseInt(port, 10);
    if (!Number.isFinite(port) || port <= 0 || port > 65535) return 0;
    try {
      const result = execSync(`netstat -ano | findstr LISTENING | findstr :${port}`, {
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'ignore']
      });
      const lines = result.trim().split('\n');
      for (const line of lines) {
        const parts = line.trim().split(/\s+/);
        const pid = parseInt(parts[parts.length - 1], 10);
        if (pid > 0) {
          // Verify it's cs2.exe
          try {
            const taskInfo = execSync(`tasklist /FI "PID eq ${pid}" /NH /FO CSV`, {
              encoding: 'utf8',
              stdio: ['pipe', 'pipe', 'ignore']
            });
            if (taskInfo.toLowerCase().includes('cs2')) {
              return pid;
            }
          } catch {
            // ignore
          }
        }
      }
    } catch {
      // No process found on port
    }
    return 0;
  }
}

module.exports = ServerManager;
