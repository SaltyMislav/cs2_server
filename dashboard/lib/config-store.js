const path = require('path');
const fs = require('fs');
const paths = require('./paths');

// Flat settings key -> location in config.json. Everything listed here lives
// in the repo's config.json — the single source of truth shared with the
// install/start scripts. The dashboard reads AND writes it directly.
// Anything not listed (PIDs, loaded matches, external webhook creds) is
// runtime state kept in the electron-store.
const SETTINGS = {
  serverDir:       { path: ['server', 'dir'], default: '' },
  server1Port:     { path: ['instances', '1', 'port'], default: 27015 },
  server1TvPort:   { path: ['instances', '1', 'tvPort'], default: 27020 },
  server1Rcon:     { path: ['instances', '1', 'rconPassword'], default: '' },
  server1Hostname: { path: ['instances', '1', 'hostname'], default: 'CS2 Tournament Server 1' },
  server1Password: { path: ['instances', '1', 'svPassword'], default: '' },
  server2Port:     { path: ['instances', '2', 'port'], default: 27025 },
  server2TvPort:   { path: ['instances', '2', 'tvPort'], default: 27030 },
  server2Rcon:     { path: ['instances', '2', 'rconPassword'], default: '' },
  server2Hostname: { path: ['instances', '2', 'hostname'], default: 'CS2 Tournament Server 2' },
  server2Password: { path: ['instances', '2', 'svPassword'], default: '' },
  webhookPort:     { path: ['webhook', 'port'], default: 27080 },
  webhookEnabled:  { path: ['webhook', 'enabled'], default: false }
};

class ConfigStore {
  /**
   * @param {string} [baseDir] directory containing config.json (default:
   *                           repo root in dev, userData when packaged)
   * @param {object} [store] injectable store for tests; must implement
   *                         get/set/delete and expose `.store`
   */
  constructor(baseDir, store) {
    this.baseDir = baseDir || paths.dataDir();
    // config.example.json ships read-only with the app; when packaged it
    // lives in resources/, not next to the writable config.json.
    this.exampleDir = baseDir || paths.assetsDir();
    if (store) {
      this.store = store;
    } else {
      const Store = require('electron-store');
      this.store = new Store({ name: 'cs2-tournament-config' });
    }
    this._fileCache = null;
    this._migrateLegacyStore();
  }

  configPath() {
    return path.join(this.baseDir, 'config.json');
  }

  // Read config.json with an mtime cache. Returns:
  //   { exists: false }                    — no file
  //   { exists: true, data }               — parsed
  //   { exists: true, invalid: true, error } — present but broken JSON
  _readFile() {
    const file = this.configPath();
    let stat;
    try {
      stat = fs.statSync(file);
    } catch {
      this._fileCache = null;
      return { exists: false };
    }
    if (this._fileCache && this._fileCache.mtimeMs === stat.mtimeMs) {
      return this._fileCache.result;
    }
    let result;
    try {
      result = { exists: true, data: JSON.parse(fs.readFileSync(file, 'utf8')) };
    } catch (err) {
      result = { exists: true, invalid: true, error: err.message };
    }
    this._fileCache = { mtimeMs: stat.mtimeMs, result };
    return result;
  }

  _writeFile(data) {
    fs.writeFileSync(this.configPath(), JSON.stringify(data, null, 2) + '\n', 'utf8');
    this._fileCache = null;
  }

  // Skeleton for a fresh config.json: prefer config.example.json so the
  // admins/install sections come along; else a minimal structure.
  _skeleton() {
    const example = path.join(this.exampleDir, 'config.example.json');
    try {
      return JSON.parse(fs.readFileSync(example, 'utf8'));
    } catch {
      return { server: {}, instances: { 1: {}, 2: {} }, webhook: {}, admins: [] };
    }
  }

  static _getPath(obj, keys) {
    let cur = obj;
    for (const k of keys) {
      if (cur == null || typeof cur !== 'object') return undefined;
      cur = cur[k];
    }
    return cur;
  }

  static _setPath(obj, keys, value) {
    let cur = obj;
    for (const k of keys.slice(0, -1)) {
      if (cur[k] == null || typeof cur[k] !== 'object') cur[k] = {};
      cur = cur[k];
    }
    cur[keys[keys.length - 1]] = value;
  }

  // One-time migration: settings that only exist in the legacy electron-store
  // (e.g. serverDir picked in the dashboard before this change) are written
  // into config.json, then removed from the store so there is exactly one
  // source of truth from here on.
  _migrateLegacyStore() {
    if (this.store.get('settingsMigrated')) return;
    const file = this._readFile();
    if (file.invalid) return; // never clobber a broken file; retry next launch

    const data = file.exists ? file.data : this._skeleton();
    let changed = false;
    for (const [key, spec] of Object.entries(SETTINGS)) {
      const legacy = this.store.get(key);
      const fileVal = ConfigStore._getPath(data, spec.path);
      if (
        legacy !== undefined &&
        legacy !== spec.default &&
        (fileVal === undefined || fileVal === '' || fileVal === spec.default)
      ) {
        ConfigStore._setPath(data, spec.path, legacy);
        changed = true;
      }
    }
    if (changed || !file.exists) this._writeFile(data);
    for (const key of Object.keys(SETTINGS)) this.store.delete(key);
    this.store.set('settingsMigrated', true);
  }

  get(key) {
    const spec = SETTINGS[key];
    if (!spec) return this.store.get(key);
    const file = this._readFile();
    if (!file.exists || file.invalid) return spec.default;
    const value = ConfigStore._getPath(file.data, spec.path);
    // An explicit "" in the file is meaningful (e.g. empty sv_password =
    // public server); only fall back to the default when the key is absent.
    return value === undefined ? spec.default : value;
  }

  set(key, value) {
    const spec = SETTINGS[key];
    if (!spec) {
      this.store.set(key, value);
      return;
    }
    const file = this._readFile();
    if (file.invalid) {
      throw new Error(
        `config.json contains invalid JSON (${file.error}) — fix or delete it, then save again`
      );
    }
    const data = file.exists ? file.data : this._skeleton();
    ConfigStore._setPath(data, spec.path, value);
    this._writeFile(data);
  }

  getAll() {
    const all = { ...this.store.store };
    for (const key of Object.keys(SETTINGS)) all[key] = this.get(key);
    return all;
  }

  // Update pinned addon versions in config.json's install section. Only the
  // provided keys are touched.
  static updateInstallVersions(baseDir, versions) {
    const cfgPath = path.join(baseDir, 'config.json');
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    if (!cfg.install || typeof cfg.install !== 'object') cfg.install = {};
    const allowed = ['metamodVersion', 'metamodBuild', 'counterStrikeSharpVersion', 'matchzyVersion'];
    for (const key of allowed) {
      if (versions[key] !== undefined) cfg.install[key] = String(versions[key]);
    }
    fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
  }

  // Add/assign the head admin in config.json's admins array: fills the first
  // empty template slot, otherwise prepends; no-op when the id already exists.
  static applyHeadAdmin(baseDir, steamId, name) {
    const cfgPath = path.join(baseDir, 'config.json');
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    cfg.admins = Array.isArray(cfg.admins) ? cfg.admins : [];
    if (cfg.admins.some(a => a && a.steamId === steamId)) return;
    const empty = cfg.admins.find(a => a && !a.steamId);
    if (empty) {
      empty.steamId = steamId;
      if (name) empty.comment = name;
    } else {
      cfg.admins.unshift({ steamId, flags: 'z', immunity: 99, comment: name || 'Head Admin' });
    }
    fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
  }
}

module.exports = ConfigStore;
module.exports.SETTINGS = SETTINGS;
