// =============================================================================
// Match stats computed from MatchZy's get5-compatible events, which the
// dashboard already persists per match (history/<matchid>.events.jsonl).
// round_end and map_result events carry a full StatsTeam payload per team —
// kills through KAST, multi-kills, clutches, first duels, utility — so no
// database or extra files are needed: a map's final stats are its map_result
// (or, for an aborted map, its last round_end).
//
// Derived metrics (ADR, HS%, KAST%, HLTV-1.0 rating) are computed here so
// every view renders the same numbers.
// =============================================================================

// Raw counters as MatchZy sends them → JS-friendly names. Keys that start
// with a digit ("1k", "1v5") get letter prefixes.
const COUNTERS = {
  kills: 'kills', deaths: 'deaths', assists: 'assists',
  flash_assists: 'flashAssists', team_kills: 'teamKills', suicides: 'suicides',
  damage: 'damage', utility_damage: 'utilityDamage',
  enemies_flashed: 'enemiesFlashed', friendlies_flashed: 'friendliesFlashed',
  knife_kills: 'knifeKills', headshot_kills: 'headshotKills',
  rounds_played: 'rounds', bomb_defuses: 'bombDefuses', bomb_plants: 'bombPlants',
  '1k': 'k1', '2k': 'k2', '3k': 'k3', '4k': 'k4', '5k': 'k5',
  '1v1': 'v1', '1v2': 'v2', '1v3': 'v3', '1v4': 'v4', '1v5': 'v5',
  first_kills_t: 'firstKillsT', first_kills_ct: 'firstKillsCt',
  first_deaths_t: 'firstDeathsT', first_deaths_ct: 'firstDeathsCt',
  trade_kills: 'tradeKills', kast: 'kastRounds', score: 'score', mvp: 'mvp'
};

const round1 = (v) => Math.round(v * 10) / 10;
const round2 = (v) => Math.round(v * 100) / 100;

class StatsReader {
  /** One raw event player → flat counter object. */
  static normalizePlayer(p) {
    const out = { steamid: String(p.steamid || ''), name: String(p.name || p.steamid || 'unknown') };
    const stats = p.stats && typeof p.stats === 'object' ? p.stats : {};
    for (const [raw, key] of Object.entries(COUNTERS)) {
      const v = Number(stats[raw]);
      out[key] = Number.isFinite(v) ? v : 0;
    }
    return out;
  }

  /** Zeroed counter object for aggregation. */
  static _blank(steamid, name) {
    const out = { steamid, name };
    for (const key of Object.values(COUNTERS)) out[key] = 0;
    return out;
  }

  static _addInto(sum, p) {
    for (const key of Object.values(COUNTERS)) sum[key] += p[key] || 0;
    if (p.name) sum.name = p.name; // latest name wins
  }

  /** Attach derived metrics (ADR, HS%, KAST%, rating, …) to a counter set. */
  static derive(p) {
    const rounds = Math.max(1, p.rounds);
    const kpr = p.kills / rounds;
    const killRating = kpr / 0.679;
    const survivalRating = ((rounds - p.deaths) / rounds) / 0.317;
    const multiKillRating =
      (p.k1 + 4 * p.k2 + 9 * p.k3 + 16 * p.k4 + 25 * p.k5) / rounds / 1.277;
    return {
      ...p,
      diff: p.kills - p.deaths,
      kd: round2(p.deaths > 0 ? p.kills / p.deaths : p.kills),
      adr: round1(p.damage / rounds),
      hsPct: p.kills > 0 ? Math.round((p.headshotKills / p.kills) * 100) : 0,
      kastPct: Math.round((p.kastRounds / rounds) * 100),
      firstKills: p.firstKillsT + p.firstKillsCt,
      firstDeaths: p.firstDeathsT + p.firstDeathsCt,
      multiKills: p.k2 + p.k3 + p.k4 + p.k5,
      clutches: p.v1 + p.v2 + p.v3 + p.v4 + p.v5,
      // HLTV 1.0: (KPR/0.679 + 0.7·survival/0.317 + multikill/1.277) / 2.7
      rating: round2((killRating + 0.7 * survivalRating + multiKillRating) / 2.7)
    };
  }

  static _teamFromEvent(t) {
    if (!t || !Array.isArray(t.players)) return null;
    return {
      name: t.name || null,
      score: t.score != null ? t.score : null,
      scoreCt: t.score_ct != null ? t.score_ct : null,
      scoreT: t.score_t != null ? t.score_t : null,
      seriesScore: t.series_score != null ? t.series_score : null,
      players: t.players.map(p => StatsReader.derive(StatsReader.normalizePlayer(p)))
    };
  }

  /**
   * Fold a series' event log into per-map finals plus a series rollup.
   * Returns null when no event carries player stats.
   */
  static computeSeriesStats(events) {
    const mapNames = {};
    const finals = new Map(); // mapNumber -> {source, event}
    let meta = { matchid: null, team1: 'Team 1', team2: 'Team 2', startedAt: null, complete: false };

    for (const e of events) {
      const type = e.type || e.event;
      if (e.matchid != null && meta.matchid == null) meta.matchid = e.matchid;
      if (!meta.startedAt && e.timestamp) meta.startedAt = e.timestamp;
      if (type === 'series_start') {
        if (e.team1 && e.team1.name) meta.team1 = e.team1.name;
        if (e.team2 && e.team2.name) meta.team2 = e.team2.name;
      }
      if ((type === 'map_picked' || type === 'going_live') && e.map_name && e.map_number != null) {
        mapNames[e.map_number] = e.map_name;
      }
      if (type === 'series_end') meta.complete = true;

      const n = e.map_number != null ? e.map_number : 0;
      const hasStats = e.team1 && Array.isArray(e.team1.players) && e.team1.players.length > 0;
      if (!hasStats) continue;
      if (type === 'map_result') {
        finals.set(n, { source: 'map_result', event: e });
      } else if (type === 'round_end') {
        const cur = finals.get(n);
        // round_end never replaces a map_result for the same map
        if (!cur || cur.source === 'round_end') finals.set(n, { source: 'round_end', event: e });
      }
    }

    if (finals.size === 0) return null;

    const maps = [...finals.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([mapNumber, { source, event }]) => ({
        mapNumber,
        mapName: mapNames[mapNumber] || null,
        source, // 'round_end' = map never finished; stats are as-of that round
        team1: StatsReader._teamFromEvent(event.team1),
        team2: StatsReader._teamFromEvent(event.team2)
      }))
      .filter(m => m.team1 && m.team2);
    if (maps.length === 0) return null;

    // Series rollup: sum each player's per-map finals across the series.
    const rollup = (teamKey) => {
      const byId = new Map();
      for (const m of maps) {
        for (const p of m[teamKey].players) {
          if (!byId.has(p.steamid)) byId.set(p.steamid, StatsReader._blank(p.steamid, p.name));
          StatsReader._addInto(byId.get(p.steamid), p);
        }
      }
      return [...byId.values()].map(StatsReader.derive).sort((a, b) => b.rating - a.rating);
    };

    const last = maps[maps.length - 1];
    return {
      ...meta,
      mapsPlayed: maps.length,
      team1SeriesScore: last.team1.seriesScore,
      team2SeriesScore: last.team2.seriesScore,
      maps,
      series: {
        team1: { name: meta.team1, players: rollup('team1') },
        team2: { name: meta.team2, players: rollup('team2') }
      }
    };
  }

  /**
   * Cross-match aggregate for one SteamID64 over many computed series.
   * @param {string} steamid
   * @param {Array<{stats, matchid}>} allSeries computeSeriesStats results
   */
  static aggregatePlayer(steamid, allSeries) {
    const sum = StatsReader._blank(String(steamid), null);
    const appearances = [];
    for (const s of allSeries) {
      if (!s) continue;
      for (const teamKey of ['team1', 'team2']) {
        const p = s.series[teamKey].players.find(x => x.steamid === String(steamid));
        if (!p) continue;
        StatsReader._addInto(sum, p);
        appearances.push({
          matchid: s.matchid,
          startedAt: s.startedAt,
          team: s.series[teamKey].name,
          vs: s.series[teamKey === 'team1' ? 'team2' : 'team1'].name,
          maps: s.mapsPlayed,
          ...StatsReader.derive({ ...p })
        });
      }
    }
    if (appearances.length === 0) return null;
    appearances.sort((a, b) => String(b.startedAt || '').localeCompare(String(a.startedAt || '')));
    return {
      steamid: String(steamid),
      name: sum.name,
      matches: appearances.length,
      total: StatsReader.derive(sum),
      appearances
    };
  }
}

module.exports = StatsReader;
module.exports.COUNTERS = COUNTERS;
