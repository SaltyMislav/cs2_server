const fs = require('fs');
const path = require('path');

// =============================================================================
// Map pool. Two modes, chosen in config.json's `mapPool` section:
//
//   active — follow CS2's official competitive pool (mapgroup mg_active).
//            The authoritative file (gamemodes.txt) ships inside CS2's VPK,
//            so it is read in fallback order:
//              1. a loose game/csgo/gamemodes.txt in the server install
//              2. SteamDatabase's GameTracking-CS2 mirror of the extracted
//                 file (updated automatically on every CS2 update)
//              3. the last successfully fetched list (persisted by caller)
//              4. the pool current at build time (below)
//   custom — the user's own list (workshop maps welcome).
//
// The Matches builder and the round generator both render from this.
// =============================================================================

// Active Duty as of 2026-07 — offline fallback only, the live sources above
// take precedence.
const FALLBACK_ACTIVE = [
  'de_dust2', 'de_inferno', 'de_mirage', 'de_nuke',
  'de_overpass', 'de_train', 'de_vertigo'
];

const REMOTE_URL = 'https://raw.githubusercontent.com/SteamDatabase/GameTracking-CS2/master/game/csgo/pak01_dir/gamemodes.txt';
const FETCH_TTL_MS = 6 * 60 * 60 * 1000; // re-check the mirror at most every 6h

// Map names land in cfg files and JSON — keep them boring.
const MAP_NAME_RE = /^[a-z0-9_]{1,64}$/;

let _cache = { at: 0, maps: null }; // in-memory fetch cache

class MapPool {
  /** Extract mg_active's map list from gamemodes.txt KeyValues text. */
  static parseMgActive(text) {
    const start = String(text).indexOf('"mg_active"');
    if (start < 0) return null;
    const mapsIdx = text.indexOf('"maps"', start);
    if (mapsIdx < 0) return null;
    const open = text.indexOf('{', mapsIdx);
    const close = text.indexOf('}', open);
    if (open < 0 || close < 0) return null;
    const maps = [];
    const re = /"([a-z0-9_]+)"/g;
    let m;
    while ((m = re.exec(text.slice(open, close))) !== null) {
      // keys only — values in this block are empty strings, which the regex
      // skips because they have no [a-z0-9_] content
      if (MAP_NAME_RE.test(m[1])) maps.push(m[1]);
    }
    return maps.length > 0 ? maps : null;
  }

  /** Loose gamemodes.txt in the server install (rare, but authoritative). */
  static readLocal(serverDir) {
    if (!serverDir) return null;
    try {
      const text = fs.readFileSync(path.join(serverDir, 'game', 'csgo', 'gamemodes.txt'), 'utf8');
      return MapPool.parseMgActive(text);
    } catch {
      return null;
    }
  }

  /** SteamDatabase mirror of the VPK-packed file. Cached for FETCH_TTL_MS. */
  static async fetchRemote() {
    if (_cache.maps && Date.now() - _cache.at < FETCH_TTL_MS) return _cache.maps;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(REMOTE_URL, { signal: controller.signal });
      if (!res.ok) return null;
      const maps = MapPool.parseMgActive(await res.text());
      if (maps) _cache = { at: Date.now(), maps };
      return maps;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  static normalizeCustom(list) {
    const out = [];
    for (const raw of Array.isArray(list) ? list : []) {
      const name = String(raw || '').trim().toLowerCase();
      if (MAP_NAME_RE.test(name) && !out.includes(name)) out.push(name);
    }
    return out;
  }

  static readSettings(dataDir) {
    let raw = null;
    try {
      raw = JSON.parse(fs.readFileSync(path.join(dataDir, 'config.json'), 'utf8')).mapPool;
    } catch { /* defaults below */ }
    const mode = raw && raw.mode === 'custom' ? 'custom' : 'active';
    return { mode, custom: MapPool.normalizeCustom(raw && raw.custom) };
  }

  static writeSettings(dataDir, settings) {
    const cfgPath = path.join(dataDir, 'config.json');
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    const clean = {
      mode: settings && settings.mode === 'custom' ? 'custom' : 'active',
      custom: MapPool.normalizeCustom(settings && settings.custom)
    };
    if (clean.mode === 'custom' && clean.custom.length === 0) {
      throw new Error('Custom mode needs at least one map');
    }
    cfg.mapPool = clean;
    fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
    return clean;
  }

  /**
   * Resolve the pool the UI and generator should use.
   * @param {object} deps {dataDir, serverDir, getStored, setStored} — stored =
   *        last-known-good active list, persisted across offline restarts.
   * @returns {mode, custom, active, source, effective}
   */
  static async resolve({ dataDir, serverDir, getStored, setStored }) {
    const settings = MapPool.readSettings(dataDir);

    let active = MapPool.readLocal(serverDir);
    let source = active ? 'server files' : null;
    if (!active) {
      active = await MapPool.fetchRemote();
      if (active) {
        source = 'live (SteamDatabase mirror)';
        if (setStored) try { setStored(active); } catch { /* cosmetic */ }
      }
    }
    if (!active && getStored) {
      const stored = MapPool.normalizeCustom(getStored());
      if (stored.length > 0) {
        active = stored;
        source = 'last fetched (offline)';
      }
    }
    if (!active) {
      active = FALLBACK_ACTIVE;
      source = 'built-in fallback';
    }

    return {
      mode: settings.mode,
      custom: settings.custom,
      active,
      source,
      effective: settings.mode === 'custom' && settings.custom.length > 0 ? settings.custom : active
    };
  }
}

module.exports = MapPool;
module.exports.FALLBACK_ACTIVE = FALLBACK_ACTIVE;
module.exports.REMOTE_URL = REMOTE_URL;
