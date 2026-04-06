const { spawn, execSync } = require('child_process');
const path = require('path');

const INSTANCE_CONFIG = {
  1: { port: 27015, tvPort: 27020 },
  2: { port: 27025, tvPort: 27030 }
};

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

    const port = this.config.get(`server${instance}Port`) || INSTANCE_CONFIG[instance].port;
    const tvPort = this.config.get(`server${instance}TvPort`) || INSTANCE_CONFIG[instance].tvPort;

    const hostname = this.config.get(`server${instance}Hostname`) || `CS2 Tournament Server ${instance}`;
    const rconPassword = this.config.get(`server${instance}Rcon`) || '';
    const svPassword = this.config.get(`server${instance}Password`) || '';

    const args = [
      '-dedicated',
      '-console',
      '-usercon',
      '-port', String(port),
      '-maxplayers', '12',
      '+game_type', '0',
      '+game_mode', '1',
      '+map', 'de_dust2',
      '+exec', 'server.cfg',
      '+tv_port', String(tvPort),
      '+tv_enable', '1',
      '+hostname', hostname
    ];

    if (rconPassword) args.push('+rcon_password', rconPassword);
    if (svPassword) args.push('+sv_password', svPassword);

    const child = spawn(cs2Exe, args, {
      detached: true,
      stdio: 'ignore',
      cwd: serverDir
    });

    child.unref();

    const pid = child.pid;
    this.config.set(`server${instance}Pid`, pid);

    return pid;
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
    const pid = this.config.get(`server${instance}Pid`) || 0;
    if (!pid) return { running: false, pid: 0, instance };

    try {
      const result = execSync(`tasklist /FI "PID eq ${pid}" /NH /FO CSV`, {
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'ignore']
      });
      const running = result.includes(String(pid));
      if (!running) {
        this.config.set(`server${instance}Pid`, 0);
      }
      return { running, pid: running ? pid : 0, instance };
    } catch {
      this.config.set(`server${instance}Pid`, 0);
      return { running: false, pid: 0, instance };
    }
  }
}

module.exports = ServerManager;
