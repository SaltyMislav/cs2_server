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
  lanMode:         { path: ['server', 'lanMode'], default: true },
  autoRestart:     { path: ['server', 'autoRestart'], default: false },
  autoAdvanceQueue:{ path: ['server', 'autoAdvanceQueue'], default: false },
  webhookPort:     { path: ['webhook', 'port'], default: 27080 },
  webhookEnabled:  { path: ['webhook', 'enabled'], default: false },
  webhookBind:     { path: ['webhook', 'bind'], default: '127.0.0.1' }
};

// Per-server settings use flat keys of the form server<N><Field> (server3Port,
// server3Rcon, …) resolved dynamically for any instance number, so the number
// of servers is only bounded by config.json's `instances` object.
const SERVER_KEY_RE = /^server(\d+)(Port|TvPort|Rcon|Hostname|Password|Gslt)$/;
const SERVER_FIELDS = {
  Port:     { prop: 'port',         default: (n) => 27015 + (n - 1) * 10 },
  TvPort:   { prop: 'tvPort',       default: (n) => 27020 + (n - 1) * 10 },
  Rcon:     { prop: 'rconPassword', default: () => '' },
  Hostname: { prop: 'hostname',     default: (n) => `CS2 Tournament Server ${n}` },
  Password: { prop: 'svPassword',   default: () => '' },
  Gslt:     { prop: 'gsltToken',    default: () => '' }
};

function settingSpec(key) {
  if (SETTINGS[key]) return SETTINGS[key];
  const m = SERVER_KEY_RE.exec(key);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  const field = SERVER_FIELDS[m[2]];
  return { path: ['instances', String(n), field.prop], default: field.default(n) };
}

// One-time config.json reset tied to a specific release. When a release needs
// every machine to regenerate config.json from the new template (schema
// change), set this to that release's version. Each machine applies the reset
// exactly once (tracked in the electron-store); the old file is kept as a
// backup next to config.json. Fresh installs (no config.json yet) skip it.
const CONFIG_RESET_VERSION = '1.4.0';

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
    this._applyOneTimeReset();
    this._migrateLegacyStore();
  }

  // See CONFIG_RESET_VERSION above. Backs up the existing config.json and
  // replaces it with a fresh copy of the template, once per machine per
  // reset version. Leaves a notice in the store so the renderer can tell
  // the user where their old settings went.
  _applyOneTimeReset() {
    if (this.store.get('configResetAppliedFor') === CONFIG_RESET_VERSION) return;
    const file = this.configPath();
    if (fs.existsSync(file)) {
      const backup = path.join(this.baseDir, `config.backup-pre-${CONFIG_RESET_VERSION}.json`);
      // Never clobber an existing backup (e.g. reset re-attempted after a
      // store wipe) — the first backup is the one with the user's settings.
      if (!fs.existsSync(backup)) fs.copyFileSync(file, backup);
      this._writeFile(this._skeleton());
      this.store.set('configResetNotice', backup);
    }
    this.store.set('configResetAppliedFor', CONFIG_RESET_VERSION);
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

    // The legacy electron-store only ever held keys for two servers.
    const legacyKeys = Object.keys(SETTINGS);
    for (const n of [1, 2]) {
      for (const suffix of Object.keys(SERVER_FIELDS)) legacyKeys.push(`server${n}${suffix}`);
    }

    const data = file.exists ? file.data : this._skeleton();
    let changed = false;
    for (const key of legacyKeys) {
      const spec = settingSpec(key);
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
    for (const key of legacyKeys) this.store.delete(key);
    this.store.set('settingsMigrated', true);
  }

  get(key) {
    const spec = settingSpec(key);
    if (!spec) return this.store.get(key);
    const file = this._readFile();
    if (!file.exists || file.invalid) return spec.default;
    const value = ConfigStore._getPath(file.data, spec.path);
    // An explicit "" in the file is meaningful (e.g. empty sv_password =
    // public server); only fall back to the default when the key is absent.
    return value === undefined ? spec.default : value;
  }

  set(key, value) {
    const spec = settingSpec(key);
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
    for (const n of this.listInstances()) {
      for (const suffix of Object.keys(SERVER_FIELDS)) {
        const key = `server${n}${suffix}`;
        all[key] = this.get(key);
      }
    }
    return all;
  }

  // Sorted numeric instance ids from config.json's `instances` object.
  // Falls back to the classic pair when the file is missing or empty so the
  // dashboard always has something to show.
  listInstances() {
    const file = this._readFile();
    let ids = [];
    if (file.exists && !file.invalid && file.data.instances && typeof file.data.instances === 'object') {
      ids = Object.keys(file.data.instances)
        .map((k) => parseInt(k, 10))
        .filter((n) => Number.isFinite(n) && n > 0);
    }
    if (ids.length === 0) ids = [1, 2];
    return ids.sort((a, b) => a - b);
  }

  // Append a new instance with non-colliding default ports. Returns its id.
  addInstance() {
    const file = this._readFile();
    if (file.invalid) {
      throw new Error(
        `config.json contains invalid JSON (${file.error}) — fix or delete it, then try again`
      );
    }
    const data = file.exists ? file.data : this._skeleton();
    if (!data.instances || typeof data.instances !== 'object') data.instances = {};

    const ids = Object.keys(data.instances)
      .map((k) => parseInt(k, 10))
      .filter((n) => Number.isFinite(n) && n > 0);
    const id = ids.length ? Math.max(...ids) + 1 : 1;

    // Default ports step by 10 per instance; skip past anything already taken.
    const used = new Set();
    for (const inst of Object.values(data.instances)) {
      if (inst && inst.port) used.add(Number(inst.port));
      if (inst && inst.tvPort) used.add(Number(inst.tvPort));
    }
    let port = SERVER_FIELDS.Port.default(id);
    let tvPort = SERVER_FIELDS.TvPort.default(id);
    while (used.has(port) || used.has(tvPort)) {
      port += 10;
      tvPort += 10;
    }

    data.instances[String(id)] = {
      port,
      tvPort,
      hostname: SERVER_FIELDS.Hostname.default(id),
      rconPassword: '',
      svPassword: '',
      gsltToken: ''
    };
    this._writeFile(data);
    return id;
  }

  removeInstance(id) {
    const file = this._readFile();
    if (file.invalid) {
      throw new Error(
        `config.json contains invalid JSON (${file.error}) — fix or delete it, then try again`
      );
    }
    if (!file.exists) throw new Error('config.json not found');
    const data = file.data;
    const key = String(id);
    if (!data.instances || !data.instances[key]) {
      throw new Error(`Server ${id} does not exist`);
    }
    if (Object.keys(data.instances).length <= 1) {
      throw new Error('At least one server must remain');
    }
    delete data.instances[key];
    this._writeFile(data);
    this.store.delete(`server${id}Pid`);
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

  static readAdmins(baseDir) {
    const cfgPath = path.join(baseDir, 'config.json');
    try {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      return Array.isArray(cfg.admins) ? cfg.admins : [];
    } catch {
      return [];
    }
  }

  static writeAdmins(baseDir, admins) {
    const cfgPath = path.join(baseDir, 'config.json');
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    cfg.admins = admins;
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
