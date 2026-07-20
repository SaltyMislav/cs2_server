const fs = require('fs');
const path = require('path');

// =============================================================================
// Match history persistence. Every typed event with a matchid is appended to
// history/<matchid>.events.jsonl; when the series ends a folded summary is
// written next to it as <matchid>.summary.json. The History page lists
// summaries (folding in-progress matches on the fly) and loads one series'
// full timeline for the round strip / veto / pause display.
// =============================================================================

class HistoryStore {
  /** @param {string} dataDir writable app data root (paths.dataDir()) */
  constructor(dataDir) {
    this.dir = path.join(dataDir, 'history');
  }

  // matchids come from the network — only ever use them in filenames after
  // whitelisting. MatchZy ids are numeric; keep letters/dash/underscore for
  // externally authored configs.
  static safeId(matchid) {
    const id = String(matchid == null ? '' : matchid);
    return /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : null;
  }

  _eventsFile(id) { return path.join(this.dir, `${id}.events.jsonl`); }
  _summaryFile(id) { return path.join(this.dir, `${id}.summary.json`); }

  /** Append one typed event. Best effort — history must never break a match. */
  append(event) {
    const id = HistoryStore.safeId(event && event.matchid);
    if (!id) return;
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      fs.appendFileSync(this._eventsFile(id), JSON.stringify(event) + '\n', 'utf8');
    } catch { /* best effort */ }
  }

  readEvents(matchid) {
    const id = HistoryStore.safeId(matchid);
    if (!id) return [];
    let text;
    try {
      text = fs.readFileSync(this._eventsFile(id), 'utf8');
    } catch {
      return [];
    }
    const events = [];
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      try { events.push(JSON.parse(line)); } catch { /* skip corrupt line */ }
    }
    return events;
  }

  /** Fold a series' events into a summary object. */
  static buildSummary(events) {
    const s = {
      matchid: null,
      instance: null,
      team1: 'Team 1',
      team2: 'Team 2',
      numMaps: null,
      startedAt: null,
      endedAt: null,
      complete: false,
      winner: null,
      team1SeriesScore: null,
      team2SeriesScore: null,
      veto: [],
      maps: []
    };

    const mapFor = (mapNumber) => {
      const n = typeof mapNumber === 'number' ? mapNumber : 0;
      let m = s.maps.find(x => x.mapNumber === n);
      if (!m) {
        m = { mapNumber: n, mapName: null, team1Score: null, team2Score: null, winner: null, rounds: [], pauses: [] };
        s.maps.push(m);
        s.maps.sort((a, b) => a.mapNumber - b.mapNumber);
      }
      return m;
    };
    // Team labels in veto/pause events arrive as "team1"/"team2" or a name.
    const teamName = (t) => (t === 'team1' ? s.team1 : t === 'team2' ? s.team2 : t || null);

    for (const e of events) {
      const type = e.type || e.event;
      if (e.matchid != null && s.matchid == null) s.matchid = e.matchid;
      if (e.instance != null) s.instance = e.instance;
      if (!s.startedAt && e.timestamp) s.startedAt = e.timestamp;
      if (e.timestamp) s.endedAt = e.timestamp;

      switch (type) {
        case 'series_start':
          if (e.team1 && e.team1.name) s.team1 = e.team1.name;
          if (e.team2 && e.team2.name) s.team2 = e.team2.name;
          if (e.num_maps != null) s.numMaps = e.num_maps;
          break;
        case 'map_picked':
          s.veto.push({ action: 'pick', team: teamName(e.team), map: e.map_name || null, mapNumber: e.map_number != null ? e.map_number : null, at: e.timestamp || null });
          if (e.map_name && e.map_number != null) mapFor(e.map_number).mapName = e.map_name;
          break;
        case 'map_vetoed':
          s.veto.push({ action: 'ban', team: teamName(e.team), map: e.map_name || null, mapNumber: null, at: e.timestamp || null });
          break;
        case 'side_picked':
          s.veto.push({ action: 'side', team: teamName(e.team), map: e.map_name || null, side: e.side || null, mapNumber: e.map_number != null ? e.map_number : null, at: e.timestamp || null });
          break;
        case 'going_live': {
          const m = mapFor(e.map_number);
          if (e.map_name) m.mapName = e.map_name;
          break;
        }
        case 'round_end': {
          const m = mapFor(e.map_number);
          const t1 = e.team1 && e.team1.score != null ? e.team1.score : null;
          const t2 = e.team2 && e.team2.score != null ? e.team2.score : null;
          m.rounds.push({
            round: e.round_number != null ? e.round_number : m.rounds.length,
            winnerSide: (e.winner && e.winner.side) || null,
            winnerTeam: teamName(e.winner && e.winner.team),
            team1Score: t1,
            team2Score: t2,
            reason: e.reason != null ? e.reason : null,
            at: e.timestamp || null
          });
          if (t1 != null) m.team1Score = t1;
          if (t2 != null) m.team2Score = t2;
          break;
        }
        case 'map_result': {
          const m = mapFor(e.map_number);
          if (e.team1 && e.team1.score != null) m.team1Score = e.team1.score;
          if (e.team2 && e.team2.score != null) m.team2Score = e.team2.score;
          m.winner = teamName(e.winner && (e.winner.team || e.winner)) || null;
          if (e.team1 && e.team1.series_score != null) s.team1SeriesScore = e.team1.series_score;
          if (e.team2 && e.team2.series_score != null) s.team2SeriesScore = e.team2.series_score;
          break;
        }
        case 'series_end':
          s.complete = true;
          if (e.team1_series_score != null) s.team1SeriesScore = e.team1_series_score;
          if (e.team2_series_score != null) s.team2SeriesScore = e.team2_series_score;
          s.winner = teamName(e.winner && (e.winner.team || e.winner)) || null;
          break;
        case 'match_paused': {
          const m = mapFor(e.map_number);
          m.pauses.push({ type: 'pause', team: teamName(e.team), pauseType: e.pause_type || null, afterRound: m.rounds.length, at: e.timestamp || null });
          break;
        }
        case 'match_unpaused': {
          const m = mapFor(e.map_number);
          m.pauses.push({ type: 'unpause', team: teamName(e.team), pauseType: e.pause_type || null, afterRound: m.rounds.length, at: e.timestamp || null });
          break;
        }
        default:
          break;
      }
    }

    for (const m of s.maps) m.rounds.sort((a, b) => a.round - b.round);
    return s;
  }

  /** Fold and persist the summary for a finished (or abandoned) series. */
  writeSummary(matchid) {
    const id = HistoryStore.safeId(matchid);
    if (!id) return null;
    const events = this.readEvents(id);
    if (events.length === 0) return null;
    const summary = HistoryStore.buildSummary(events);
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      fs.writeFileSync(this._summaryFile(id), JSON.stringify(summary, null, 2), 'utf8');
    } catch { /* best effort */ }
    return summary;
  }

  /**
   * All known series, newest first. Finished series read their stored
   * summary; in-progress ones are folded from events on the fly.
   */
  list() {
    let files;
    try {
      files = fs.readdirSync(this.dir);
    } catch {
      return [];
    }
    const ids = new Set();
    for (const f of files) {
      const m = /^([A-Za-z0-9_-]{1,64})\.(?:events\.jsonl|summary\.json)$/.exec(f);
      if (m) ids.add(m[1]);
    }
    const out = [];
    for (const id of ids) {
      let summary = null;
      try {
        summary = JSON.parse(fs.readFileSync(this._summaryFile(id), 'utf8'));
      } catch { /* no summary yet — series still running or app quit mid-match */ }
      if (!summary) {
        const events = this.readEvents(id);
        if (events.length === 0) continue;
        summary = HistoryStore.buildSummary(events);
      }
      // The list view only needs the headline; strip the heavy parts.
      out.push({
        matchid: summary.matchid != null ? summary.matchid : id,
        instance: summary.instance,
        team1: summary.team1,
        team2: summary.team2,
        numMaps: summary.numMaps,
        startedAt: summary.startedAt,
        endedAt: summary.endedAt,
        complete: summary.complete,
        winner: summary.winner,
        team1SeriesScore: summary.team1SeriesScore,
        team2SeriesScore: summary.team2SeriesScore,
        maps: summary.maps.map(m => ({
          mapNumber: m.mapNumber,
          mapName: m.mapName,
          team1Score: m.team1Score,
          team2Score: m.team2Score,
          rounds: m.rounds.length
        }))
      });
    }
    out.sort((a, b) => String(b.startedAt || '').localeCompare(String(a.startedAt || '')));
    return out;
  }

  /** Full detail for one series: summary + raw event timeline. */
  load(matchid) {
    const id = HistoryStore.safeId(matchid);
    if (!id) return null;
    const events = this.readEvents(id);
    if (events.length === 0) return null;
    let summary = null;
    try {
      summary = JSON.parse(fs.readFileSync(this._summaryFile(id), 'utf8'));
    } catch { /* fold below */ }
    if (!summary || !summary.complete) summary = HistoryStore.buildSummary(events);
    return { summary, events };
  }
}

module.exports = HistoryStore;
