const Store = require('electron-store');

const schema = {
  serverDir: { type: 'string', default: '' },
  server1Port: { type: 'number', default: 27015 },
  server1TvPort: { type: 'number', default: 27020 },
  server1Rcon: { type: 'string', default: '' },
  server2Port: { type: 'number', default: 27025 },
  server2TvPort: { type: 'number', default: 27030 },
  server2Rcon: { type: 'string', default: '' },
  server1Pid: { type: 'number', default: 0 },
  server2Pid: { type: 'number', default: 0 },
  webhookPort: { type: 'number', default: 27080 },
  webhookEnabled: { type: 'boolean', default: false }
};

class ConfigStore {
  constructor() {
    this.store = new Store({
      name: 'cs2-tournament-config',
      schema
    });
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
