const EventEmitter = require('events');

// =============================================================================
// Typed dispatch for MatchZy's get5-compatible match events. The webhook
// receiver hands every decorated event here; the dispatcher normalises it,
// folds it into a per-instance live snapshot (so score/phase updates can be
// pushed to the UI without an RCON round-trip), and re-emits it both as a
// generic 'event' and under its own type name.
// =============================================================================

// Event names MatchZy emits (get5-compatible). Anything else still flows
// through as `known: false` so the feed and history never drop data.
const EVENT_TYPES = [
  'series_start',
  'map_picked',
  'map_vetoed',
  'side_picked',
  'going_live',
  'round_end',
  'map_result',
  'series_end',
  'match_paused',
  'match_unpaused'
];

function num(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

class EventDispatcher extends EventEmitter {
  constructor() {
    super();
    this._live = {}; // instance -> live match snapshot folded from events
  }

  /**
   * Normalise and route one decorated webhook event. Returns the typed event
   * (or null when the payload has no event name at all).
   */
  dispatch(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const type = raw.event || raw.type;
    if (!type) return null;
    const typed = { ...raw, type, known: EVENT_TYPES.includes(type) };
    this._fold(typed);
    this.emit('event', typed);
    if (typed.known) this.emit(type, typed);
    return typed;
  }

  /** Live snapshot for one instance (null when no events seen yet). */
  liveState(instance) {
    return this._live[instance] || null;
  }

  /** All live snapshots, keyed by instance. */
  liveStates() {
    return { ...this._live };
  }

  clear(instance) {
    delete this._live[instance];
  }

  // Fold an event into the per-instance snapshot. Fields mirror what
  // probeMatchZyStatus() returns over RCON so the renderer can merge either
  // source into the same display.
  _fold(e) {
    if (e.instance == null) return;
    const prior = this._live[e.instance];
    // A new series replaces whatever was on the card before.
    const s = e.type === 'series_start' || !prior || String(prior.matchid) !== String(e.matchid)
      ? { matchid: e.matchid != null ? e.matchid : null }
      : prior;

    switch (e.type) {
      case 'series_start':
        s.phase = 'warmup';
        s.team1 = (e.team1 && e.team1.name) || null;
        s.team2 = (e.team2 && e.team2.name) || null;
        s.numMaps = num(e.num_maps);
        s.team1Series = 0;
        s.team2Series = 0;
        s.team1Score = 0;
        s.team2Score = 0;
        break;
      case 'map_picked':
      case 'side_picked':
        if (e.map_name) s.mapName = e.map_name;
        break;
      case 'going_live':
        s.phase = 'live';
        s.mapNumber = num(e.map_number);
        if (e.map_name) s.mapName = e.map_name;
        s.team1Score = 0;
        s.team2Score = 0;
        s.paused = false;
        break;
      case 'round_end':
        s.phase = s.paused ? s.phase : 'live';
        s.mapNumber = num(e.map_number) != null ? num(e.map_number) : s.mapNumber;
        s.roundNumber = num(e.round_number);
        if (e.team1 && e.team1.score != null) s.team1Score = e.team1.score;
        if (e.team2 && e.team2.score != null) s.team2Score = e.team2.score;
        break;
      case 'map_result':
        if (e.team1 && e.team1.series_score != null) s.team1Series = e.team1.series_score;
        if (e.team2 && e.team2.series_score != null) s.team2Series = e.team2.series_score;
        if (e.team1 && e.team1.score != null) s.team1Score = e.team1.score;
        if (e.team2 && e.team2.score != null) s.team2Score = e.team2.score;
        break;
      case 'series_end':
        s.phase = 'finished';
        if (e.team1_series_score != null) s.team1Series = e.team1_series_score;
        if (e.team2_series_score != null) s.team2Series = e.team2_series_score;
        break;
      case 'match_paused':
        s.paused = true;
        s.phase = 'paused';
        break;
      case 'match_unpaused':
        s.paused = false;
        s.phase = 'live';
        break;
      default:
        break;
    }
    s.updatedAt = e.timestamp || new Date().toISOString();
    this._live[e.instance] = s;
  }
}

module.exports = EventDispatcher;
module.exports.EVENT_TYPES = EVENT_TYPES;
