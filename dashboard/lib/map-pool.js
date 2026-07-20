const fs = require('fs');
const path = require('path');

// =============================================================================
// Map pool. Two modes, chosen in config.json's `mapPool` section:
//
//   active — follow CS2's official competitive pool. The authoritative file
//            (gamemodes.txt) ships inside CS2's VPK, so it is read in
//            fallback order:
//              1. a loose game/csgo/gamemodes.txt in the server install
//              2. SteamDatabase's GameTracking-CS2 mirror of the extracted
//                 file (updated automatically on every CS2 update)
//              3. the last successfully fetched list (persisted by caller)
//              4. the pool current at build time (below)
//
//            Valve no longer maintains the mg_active mapgroup (it still
//            lists a Train/Overpass/Vertigo mix that was never a real
//            pool), so the pools are derived from the parts of the file
//            that ARE kept current on rotation updates:
//              - 5v5 Active Duty: the "competitive" template at the top,
//                filtered by each map's own single-map group carrying
//                grouptype "active" (the template alone also lists reserve
//                and hostage maps; the tag alone also marks night/short
//                variants — hence the intersection).
//              - Wingman: the "2v2" template as-is. The grouptype tags
//                only track the 5v5 pool, so there is no second signal to
//                intersect with — the template is all Valve maintains.
//   custom — the user's own list (workshop maps welcome). Applies to every
//            gamemode.
//
// The Matches builder and the round generator both render from this,
// picking the pool that matches the match's gamemode (5v5 vs wingman).
// =============================================================================

// Pools as of 2026-07 (Season 5: Cache in, Overpass out) — offline fallback
// only, the live sources above take precedence.
const FALLBACK_ACTIVE = [
  'de_ancient', 'de_anubis', 'de_cache', 'de_dust2',
  'de_inferno', 'de_mirage', 'de_nuke'
];
const FALLBACK_WINGMAN = [
  'de_debris', 'de_eldorado', 'de_inferno', 'de_nuke',
  'de_overpass', 'de_poseidon', 'de_vertigo'
];

const REMOTE_URL = 'https://raw.githubusercontent.com/SteamDatabase/GameTracking-CS2/master/game/csgo/pak01_dir/gamemodes.txt';
const FETCH_TTL_MS = 6 * 60 * 60 * 1000; // re-check the mirror at most every 6h

// Map names land in cfg files and JSON — keep them boring.
const MAP_NAME_RE = /^[a-z0-9_]{1,64}$/;

let _cache = { at: 0, pools: null }; // in-memory fetch cache

class MapPool {
  /** Slice out the { ... } block that starts at the first `{` at/after idx. */
  static _braceBlock(text, idx) {
    const open = text.indexOf('{', idx);
    if (open < 0) return null;
    let depth = 0;
    for (let i = open; i < text.length; i++) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}' && --depth === 0) return text.slice(open + 1, i);
    }
    return null;
  }

  /**
   * Extract one pool from gamemodes.txt KeyValues text: the ordered mapgroup
   * refs of a template (e.g. `"mg_de_cache" "1"`), resolved to map names via
   * each group's own single-map definition. A definition is the group name
   * followed by `{` — template refs are the name followed by a quoted sort
   * index, so they can't match the definition pattern.
   */
  static _parseTemplatePool(text, templateName, requireActiveTag, minSize) {
    text = String(text);
    const tplIdx = text.indexOf('"' + templateName + '"');
    if (tplIdx < 0) return null;
    const tplBlock = MapPool._braceBlock(text, tplIdx);
    if (!tplBlock) return null;
    const ordered = [];
    const refRe = /"(mg_[a-z0-9_]+)"\s*"\d+"/g;
    let m;
    while ((m = refRe.exec(tplBlock)) !== null) ordered.push(m[1]);

    const maps = [];
    for (const group of ordered) {
      const def = new RegExp('"' + group + '"\\s*\\{').exec(text);
      if (!def) continue;
      const block = MapPool._braceBlock(text, def.index);
      if (!block) continue;
      if (requireActiveTag && !/"grouptype"\s*"active"/.test(block)) continue;
      const mapsIdx = block.indexOf('"maps"');
      if (mapsIdx < 0) continue;
      const mapsBlock = MapPool._braceBlock(block, mapsIdx);
      if (!mapsBlock) continue;
      const names = (mapsBlock.match(/"[a-z0-9_]+"/g) || []).map(s => s.slice(1, -1));
      if (names.length === 1 && MAP_NAME_RE.test(names[0]) && !maps.includes(names[0])) {
        maps.push(names[0]);
      }
    }
    // A pool this small means the file format changed, not that Valve shrank
    // the rotation — treat it as a failed parse so fallbacks kick in.
    return maps.length >= minSize ? maps : null;
  }

  /** Current 5v5 Active Duty list, or null if it can't be derived. */
  static parseActiveDuty(text) {
    return MapPool._parseTemplatePool(text, 'competitive', true, 5);
  }

  /** Current Wingman (2v2) rotation, or null if it can't be derived. */
  static parseWingman(text) {
    return MapPool._parseTemplatePool(text, '2v2', false, 3);
  }

  /** Both pools from one gamemodes.txt, or null when neither parses. */
  static parsePools(text) {
    const active = MapPool.parseActiveDuty(text);
    const wingman = MapPool.parseWingman(text);
    return active || wingman ? { active, wingman } : null;
  }

  /** Loose gamemodes.txt in the server install (rare, but authoritative). */
  static readLocal(serverDir) {
    if (!serverDir) return null;
    try {
      const text = fs.readFileSync(path.join(serverDir, 'game', 'csgo', 'gamemodes.txt'), 'utf8');
      return MapPool.parsePools(text);
    } catch {
      return null;
    }
  }

  /** SteamDatabase mirror of the VPK-packed file. Cached for FETCH_TTL_MS. */
  static async fetchRemote() {
    if (_cache.pools && Date.now() - _cache.at < FETCH_TTL_MS) return _cache.pools;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(REMOTE_URL, { signal: controller.signal });
      if (!res.ok) return null;
      const pools = MapPool.parsePools(await res.text());
      if (pools) _cache = { at: Date.now(), pools };
      return pools;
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
   * Resolve the pools the UI and generator should use.
   * @param {object} deps {dataDir, serverDir, getStored, setStored} — stored =
   *        last-known-good pools, persisted across offline restarts. Legacy
   *        installs stored a bare array (the pre-wingman active list).
   * @returns {mode, custom, active, wingman, source, wingmanSource,
   *           effective, effectiveWingman}
   */
  static async resolve({ dataDir, serverDir, getStored, setStored }) {
    const settings = MapPool.readSettings(dataDir);

    let pools = MapPool.readLocal(serverDir);
    let liveSource = pools ? 'server files' : null;
    if (!pools) {
      pools = await MapPool.fetchRemote();
      if (pools) liveSource = 'live (SteamDatabase mirror)';
    }

    let stored = { active: null, wingman: null };
    if (getStored) {
      try {
        const raw = getStored();
        const norm = (v) => {
          const list = MapPool.normalizeCustom(v);
          return list.length > 0 ? list : null;
        };
        if (Array.isArray(raw)) stored.active = norm(raw);
        else if (raw && typeof raw === 'object') {
          stored = { active: norm(raw.active), wingman: norm(raw.wingman) };
        }
      } catch { /* treat as no stored data */ }
    }

    // Each pool falls back independently: live → last fetched → built-in.
    const pick = (live, storedList, fallback) => {
      if (live) return { list: live, source: liveSource };
      if (storedList) return { list: storedList, source: 'last fetched (offline)' };
      return { list: fallback, source: 'built-in fallback' };
    };
    const active = pick(pools && pools.active, stored.active, FALLBACK_ACTIVE);
    const wingman = pick(pools && pools.wingman, stored.wingman, FALLBACK_WINGMAN);

    // Persist the freshest live data without clobbering the other pool's
    // last-known-good copy if only one parsed this time.
    if (setStored && pools) {
      try {
        setStored({
          active: (pools.active || stored.active) || undefined,
          wingman: (pools.wingman || stored.wingman) || undefined
        });
      } catch { /* cosmetic */ }
    }

    const custom = settings.mode === 'custom' && settings.custom.length > 0 ? settings.custom : null;
    return {
      mode: settings.mode,
      custom: settings.custom,
      active: active.list,
      wingman: wingman.list,
      source: active.source,
      wingmanSource: wingman.source,
      effective: custom || active.list,
      effectiveWingman: custom || wingman.list
    };
  }
}

module.exports = MapPool;
module.exports.FALLBACK_ACTIVE = FALLBACK_ACTIVE;
module.exports.FALLBACK_WINGMAN = FALLBACK_WINGMAN;
module.exports.REMOTE_URL = REMOTE_URL;
