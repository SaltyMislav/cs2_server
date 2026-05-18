const Store = require('electron-store');
const path = require('path');
const fs = require('fs');

const schema = {
  serverDir: { type: 'string', default: '' },
  server1Port: { type: 'number', default: 27015 },
  server1TvPort: { type: 'number', default: 27020 },
  server1Rcon: { type: 'string', default: '' },
  server1Hostname: { type: 'string', default: 'CS2 Tournament Server 1' },
  server1Password: { type: 'string', default: '' },
  server2Port: { type: 'number', default: 27025 },
  server2TvPort: { type: 'number', default: 27030 },
  server2Rcon: { type: 'string', default: '' },
  server2Hostname: { type: 'string', default: 'CS2 Tournament Server 2' },
  server2Password: { type: 'string', default: '' },
  server1Pid: { type: 'number', default: 0 },
  server2Pid: { type: 'number', default: 0 },
  webhookPort: { type: 'number', default: 27080 },
  webhookEnabled: { type: 'boolean', default: false }
};

/**
 * Load config.json from the repo root and map it to the flat ConfigStore keys.
 */
function loadConfigFile() {
  const configPath = path.join(__dirname, '..', '..', 'config.json');
  if (!fs.existsSync(configPath)) return null;

  try {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    const mapped = {};

    if (raw.server) {
      if (raw.server.dir) mapped.serverDir = raw.server.dir;
    }

    if (raw.instances) {
      for (const inst of ['1', '2']) {
        const ic = raw.instances[inst];
        if (!ic) continue;
        if (ic.port) mapped[`server${inst}Port`] = ic.port;
        if (ic.tvPort) mapped[`server${inst}TvPort`] = ic.tvPort;
        if (ic.rconPassword !== undefined) mapped[`server${inst}Rcon`] = ic.rconPassword;
        if (ic.hostname) mapped[`server${inst}Hostname`] = ic.hostname;
        // Use hasOwnProperty so an explicit "" in config.json clears the stored password
        if (Object.prototype.hasOwnProperty.call(ic, 'svPassword')) {
          mapped[`server${inst}Password`] = ic.svPassword;
        }
      }
    }

    if (raw.webhook) {
      if (raw.webhook.port) mapped.webhookPort = raw.webhook.port;
      if (raw.webhook.enabled !== undefined) mapped.webhookEnabled = raw.webhook.enabled;
    }

    return mapped;
  } catch {
    return null;
  }
}

class ConfigStore {
  constructor() {
    this.store = new Store({
      name: 'cs2-tournament-config',
      schema
    });

    // On first run (or when config.json changes), seed from config.json
    this._seedFromConfigFile();
  }

  _seedFromConfigFile() {
    const fileConfig = loadConfigFile();
    if (!fileConfig) return;

    // Password fields are canonical from config.json — always sync them so an
    // explicit "" in config.json can clear a stale stored password. Other
    // fields only seed when the store is still at its default.
    const passwordFields = new Set([
      'server1Password', 'server2Password',
      'server1Rcon', 'server2Rcon'
    ]);

    for (const [key, value] of Object.entries(fileConfig)) {
      if (passwordFields.has(key)) {
        this.store.set(key, value);
        continue;
      }
      const current = this.store.get(key);
      const defaultVal = schema[key] ? schema[key].default : undefined;
      if (current === defaultVal || current === '' || current === 0) {
        this.store.set(key, value);
      }
    }
  }

  get(key) {
    return this.store.get(key);
  }

  set(key, value) {
    this.store.set(key, value);
  }

  getAll() {
    return this.store.store;
  }
}

module.exports = ConfigStore;
