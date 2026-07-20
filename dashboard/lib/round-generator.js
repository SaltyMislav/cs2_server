const fs = require('fs');
const path = require('path');
const MatchManager = require('./match-manager');
const MapPool = require('./map-pool');

// =============================================================================
// Round generator: turn a list of library teams into one get5 match config
// per pairing. Pairing modes:
//
//   manual      — teams are already in pair order: (1,2), (3,4), …
//   seeded      — bracket seeding: 1 vs N, 2 vs N-1, …
//   round-robin — every team plays every other team (all C(N,2) pairings)
//
// Configs mirror what the Matches page builder produces so the rest of the
// dashboard (load, queue, history) treats them identically.
// =============================================================================

const FORMATS = {
  '1':       { numMaps: 1, playersPerTeam: 5, wingman: false, label: 'Bo1' },
  '3':       { numMaps: 3, playersPerTeam: 5, wingman: false, label: 'Bo3' },
  '5':       { numMaps: 5, playersPerTeam: 5, wingman: false, label: 'Bo5' },
  'wingman': { numMaps: 1, playersPerTeam: 2, wingman: true, label: 'Wingman' }
};

// Used only when the caller's pool is missing or smaller than the format
// needs — normally main resolves the configured pool for the chosen gamemode
// (Active Duty / Wingman, or custom) and passes it in.
const defaultMapPool = (fmt) => fmt.wingman ? MapPool.FALLBACK_WINGMAN : MapPool.FALLBACK_ACTIVE;

class RoundGenerator {
  /** Pair an ordered team list. Returns [[a,b], …]; throws on bad input. */
  static pair(teams, mode) {
    const n = teams.length;
    if (mode === 'round-robin') {
      if (n < 2) throw new Error('Round-robin needs at least 2 teams');
      const out = [];
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) out.push([teams[i], teams[j]]);
      }
      return out;
    }
    if (n < 2 || n % 2 !== 0) {
      throw new Error(`${mode === 'seeded' ? 'Seeded' : 'Manual'} pairing needs an even number of teams (got ${n})`);
    }
    const out = [];
    if (mode === 'seeded') {
      for (let i = 0; i < n / 2; i++) out.push([teams[i], teams[n - 1 - i]]);
    } else { // manual: selection order
      for (let i = 0; i < n; i += 2) out.push([teams[i], teams[i + 1]]);
    }
    return out;
  }

  // Same slug rules as the Matches page filename generator.
  static slug(v) {
    return String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 12);
  }

  /** One get5 config for a pairing, shaped like the builder's output. */
  static buildConfig(team1, team2, fmt, mapPool) {
    const clampReady = (team) => {
      const count = Object.keys(team.players || {}).length;
      return Math.max(1, Math.min(fmt.playersPerTeam, count || fmt.playersPerTeam));
    };
    const teamEntry = (t) => ({
      name: t.name,
      tag: t.tag || String(t.name).substring(0, 5).toUpperCase(),
      flag: t.flag || 'US',
      players: t.players && typeof t.players === 'object' ? t.players : {},
      ...(t.coaches && Object.keys(t.coaches).length > 0 ? { coaches: t.coaches } : {})
    });
    return {
      clinch_series: true,
      min_spectators_to_ready: 0,
      skip_veto: false,
      veto_first: 'team1',
      cvars: { hostname: `Tournament Server - ${fmt.label}` },
      matchid: '', // assigned by saveConfig / at load time
      num_maps: fmt.numMaps,
      players_per_team: fmt.playersPerTeam,
      wingman: fmt.wingman,
      side_type: 'knife',
      maplist: mapPool,
      coaches_per_team: 0,
      coaches_must_ready: false,
      min_players_to_ready: Math.min(clampReady(team1), clampReady(team2)),
      team1: teamEntry(team1),
      team2: teamEntry(team2)
    };
  }

  /**
   * Generate and save one config per pairing.
   * @param {string} repoDir data dir (contains get5/)
   * @param {object} opts {teams: [{name,tag,flag,players,coaches?}…] in order,
   *                       format: '1'|'3'|'5'|'wingman',
   *                       pairing: 'manual'|'seeded'|'round-robin',
   *                       mapPool?: string[]}
   * @returns {created: [{filename, team1, team2}], errors: string[]}
   */
  static generate(repoDir, opts) {
    const fmt = FORMATS[String(opts.format)] || FORMATS['3'];
    const mapPool = Array.isArray(opts.mapPool) && opts.mapPool.length >= fmt.numMaps
      ? opts.mapPool
      : defaultMapPool(fmt);
    const teams = Array.isArray(opts.teams) ? opts.teams.filter(t => t && t.name) : [];
    const pairs = RoundGenerator.pair(teams, opts.pairing || 'manual');

    // Dedupe filenames against the get5/ dir AND within this batch.
    const existing = new Set();
    try {
      for (const f of fs.readdirSync(path.join(repoDir, 'get5'))) existing.add(f);
    } catch { /* no get5 dir yet — saveConfig creates it */ }

    const created = [];
    const errors = [];
    for (const [t1, t2] of pairs) {
      const base = `${RoundGenerator.slug(t1.name) || 'team1'}_vs_${RoundGenerator.slug(t2.name) || 'team2'}_${fmt.label.toLowerCase()}`;
      let candidate = base;
      for (let i = 2; existing.has(`${candidate}.json`); i++) candidate = `${base}_${i}`;
      const filename = `${candidate}.json`;

      const config = RoundGenerator.buildConfig(t1, t2, fmt, mapPool);
      config.matchid = candidate;
      const res = MatchManager.saveConfig(repoDir, filename, config);
      if (res.success) {
        existing.add(filename);
        created.push({ filename, team1: t1.name, team2: t2.name, numMaps: fmt.numMaps });
      } else {
        errors.push(`${t1.name} vs ${t2.name}: ${res.error}`);
      }
    }
    return { created, errors };
  }
}

module.exports = RoundGenerator;
module.exports.FORMATS = FORMATS;
