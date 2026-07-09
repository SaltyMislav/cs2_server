const { spawn, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const paths = require('./paths');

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

  async start(instance) {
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
    const maxPlayers = String(serverConfig.maxPlayers || 12);
    const gameType = String(serverConfig.gameType !== undefined ? serverConfig.gameType : 0);
    const gameMode = String(serverConfig.gameMode !== undefined ? serverConfig.gameMode : 1);
    const defaultMap = serverConfig.defaultMap || 'de_dust2';
    const lanMode = serverConfig.lanMode !== undefined ? serverConfig.lanMode : true;
    const tags = serverConfig.tags || 'tournament,competitive,matchzy';

    // Deploy repo configs to server directory before starting
    this._deployConfigs(serverDir);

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

    // Use 'cmd /c start' to open a visible console window for the server.
    // Quote empty strings too — otherwise an empty value collapses during join
    // and the next +cvar gets misparsed as the previous cvar's value.
    const argsStr = args.map(a => (a === '' || a.includes(' ')) ? `"${a}"` : a).join(' ');
    const cmdLine = `start "CS2 Server ${instance}" /wait "${cs2Exe}" ${argsStr}`;
    const child = spawn('cmd.exe', ['/c', cmdLine], {
      detached: true,
      stdio: 'ignore',
      cwd: serverDir,
      windowsVerbatimArguments: true
    });

    child.unref();

    // Wait briefly then find the actual cs2.exe PID by port
    await new Promise(resolve => setTimeout(resolve, 3000));
    const cs2Pid = this._findCs2PidByPort(port);
    this.config.set(`server${instance}Pid`, cs2Pid || child.pid);

    return cs2Pid || child.pid;
  }

  async stop(instance) {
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
   * Also generates admins_simple.ini from config.json admins list.
   */
  _deployConfigs(serverDir) {
    const csgoDir = path.join(serverDir, 'game', 'csgo');

    // Deploy cfg/ and addons/ — read-only defaults bundled with the app
    this._copyDirRecursive(path.join(paths.assetsDir(), 'cfg'), path.join(csgoDir, 'cfg'));
    this._copyDirRecursive(path.join(paths.assetsDir(), 'addons'), path.join(csgoDir, 'addons'));

    // Deploy get5/ match configs — user data (matches, teams)
    this._copyDirRecursive(path.join(paths.dataDir(), 'get5'), path.join(csgoDir, 'get5'));

    // Generate admins_simple.ini from config.json
    this._generateAdminsIni(csgoDir);
  }

  /**
   * Generate admins_simple.ini from config.json admins list.
   */
  _generateAdminsIni(csgoDir) {
    const fileConfig = loadServerConfig();
    const admins = fileConfig.admins;
    if (!admins || !admins.length) return;

    const lines = [
      '// Auto-generated from config.json — do not edit directly',
      ''
    ];
    for (const admin of admins) {
      const comment = admin.comment ? `    // ${admin.comment}` : '';
      lines.push(`"${admin.steamId}" "${admin.immunity || 0}:${admin.flags || 'z'}"${comment}`);
    }
    lines.push('');

    const adminsDir = path.join(csgoDir, 'addons', 'sourcemod', 'configs');
    if (!fs.existsSync(adminsDir)) fs.mkdirSync(adminsDir, { recursive: true });
    fs.writeFileSync(path.join(adminsDir, 'admins_simple.ini'), lines.join('\n'), 'utf8');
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
