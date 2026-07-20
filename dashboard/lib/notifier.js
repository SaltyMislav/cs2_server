// =============================================================================
// External webhook forwarder — pushes MatchZy match events to an external
// URL. Two modes, picked by URL: Discord webhooks get a formatted embed,
// anything else gets the raw event JSON (tournament platforms, custom bots).
// Config is read per event so Settings changes apply without a restart.
// =============================================================================

const DEFAULT_EVENTS = ['series_start', 'going_live', 'map_result', 'series_end'];

// Event types the UI offers checkboxes for (superset of the defaults).
const KNOWN_EVENTS = ['series_start', 'going_live', 'round_end', 'map_result', 'series_end'];

class Notifier {
  /**
   * @param {object} deps
   * @param {() => {url, headerKey, headerValue, events}} deps.getConfig
   * @param {(event: object) => object|null} deps.getMatchContext loadedMatches
   *        entry for the event's server instance (team names, Bo format)
   * @param {(status: {ok, error?, type}) => void} [deps.onStatus]
   */
  constructor({ getConfig, getMatchContext, onStatus }) {
    this.getConfig = getConfig;
    this.getMatchContext = getMatchContext || (() => null);
    this.onStatus = onStatus || (() => {});
  }

  static isDiscordUrl(url) {
    return /^https:\/\/(discord\.com|discordapp\.com|ptb\.discord\.com|canary\.discord\.com)\/api\/webhooks\//.test(String(url || ''));
  }

  async handleEvent(event) {
    const cfg = this.getConfig();
    if (!cfg || !cfg.url) return;
    const type = event.event || event.type;
    const wanted = Array.isArray(cfg.events) && cfg.events.length > 0 ? cfg.events : DEFAULT_EVENTS;
    if (!type || !wanted.includes(type)) return;
    try {
      await this._send(cfg, event);
      this.onStatus({ ok: true, type });
    } catch (err) {
      this.onStatus({ ok: false, type, error: err.message });
    }
  }

  // Fires a fabricated series_start so wiring is verifiable without playing
  // a match. Bypasses the event-type filter on purpose.
  async sendTest() {
    const cfg = this.getConfig();
    if (!cfg || !cfg.url) return { success: false, error: 'No external webhook URL configured' };
    const event = {
      event: 'series_start',
      matchid: 0,
      num_maps: 3,
      team1: { name: 'Team A' },
      team2: { name: 'Team B' },
      test: true,
      timestamp: new Date().toISOString()
    };
    try {
      await this._send(cfg, event);
      return { success: true, discord: Notifier.isDiscordUrl(cfg.url) };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  // POST with a 10s timeout; one retry after 2s. Throws on final failure.
  async _send(cfg, event) {
    const body = Notifier.isDiscordUrl(cfg.url)
      ? JSON.stringify(this._discordPayload(event))
      : JSON.stringify(event);
    const headers = { 'Content-Type': 'application/json' };
    if (cfg.headerKey && cfg.headerValue) headers[cfg.headerKey] = cfg.headerValue;

    let lastErr;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt > 0) await new Promise(r => setTimeout(r, 2000));
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        const res = await fetch(cfg.url, { method: 'POST', headers, body, signal: controller.signal });
        if (res.ok) return;
        lastErr = new Error(`HTTP ${res.status} from external webhook`);
      } catch (err) {
        lastErr = err.name === 'AbortError' ? new Error('External webhook timed out (10s)') : err;
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastErr;
  }

  // ---------------------------------------------------------------------------
  // Discord embed formatting
  // ---------------------------------------------------------------------------
  _teams(event) {
    const ctx = this.getMatchContext(event) || {};
    const t1 = (event.team1 && event.team1.name) || ctx.team1 || 'Team 1';
    const t2 = (event.team2 && event.team2.name) || ctx.team2 || 'Team 2';
    return { t1, t2, ctx };
  }

  _discordPayload(event) {
    const type = event.event || event.type || 'event';
    const { t1, t2, ctx } = this._teams(event);
    const numMaps = event.num_maps || ctx.numMaps;
    const bo = numMaps ? ` (Bo${numMaps})` : '';
    const mapNo = event.map_number != null ? event.map_number + 1 : null;

    let title, description, color;
    switch (type) {
      case 'series_start':
        title = `Match starting: ${t1} vs ${t2}${bo}`;
        description = event.test ? 'Test event from the CS2 Tournament Dashboard.' : 'Teams are connecting and readying up.';
        color = 0x58a6ff;
        break;
      case 'going_live': {
        title = `LIVE: ${t1} vs ${t2}`;
        description = mapNo ? `Map ${mapNo}${numMaps ? ` of ${numMaps}` : ''} is live.` : 'The match is live.';
        color = 0x3fb950;
        break;
      }
      case 'round_end': {
        const s1 = event.team1 && event.team1.score != null ? event.team1.score : '?';
        const s2 = event.team2 && event.team2.score != null ? event.team2.score : '?';
        title = `${t1} ${s1} : ${s2} ${t2}`;
        description = event.round_number != null ? `End of round ${event.round_number + 1}.` : 'Round over.';
        color = 0x8b949e;
        break;
      }
      case 'map_result': {
        const s1 = event.team1 && event.team1.score != null ? event.team1.score : '?';
        const s2 = event.team2 && event.team2.score != null ? event.team2.score : '?';
        title = `Map result: ${t1} ${s1} : ${s2} ${t2}`;
        const ser1 = event.team1 && event.team1.series_score;
        const ser2 = event.team2 && event.team2.series_score;
        description = (ser1 != null && ser2 != null) ? `Series: ${ser1} : ${ser2}${bo}` : `Map ${mapNo || ''} finished.`;
        color = 0xd29922;
        break;
      }
      case 'series_end': {
        const ser1 = event.team1_series_score != null ? event.team1_series_score : (event.team1 && event.team1.series_score);
        const ser2 = event.team2_series_score != null ? event.team2_series_score : (event.team2 && event.team2.series_score);
        title = `Final: ${t1} ${ser1 != null ? ser1 : '?'} : ${ser2 != null ? ser2 : '?'} ${t2}`;
        description = 'Series over. GGs!';
        color = 0xa371f7;
        break;
      }
      default:
        title = `${type}: ${t1} vs ${t2}`;
        description = '';
        color = 0x8b949e;
    }

    const footerBits = [];
    if (event.matchid != null) footerBits.push(`match ${event.matchid}`);
    if (event.instance != null) footerBits.push(`server ${event.instance}`);

    return {
      embeds: [{
        title: title.slice(0, 256),
        description,
        color,
        footer: footerBits.length ? { text: footerBits.join(' · ') } : undefined,
        timestamp: event.timestamp || new Date().toISOString()
      }]
    };
  }
}

module.exports = Notifier;
module.exports.DEFAULT_EVENTS = DEFAULT_EVENTS;
module.exports.KNOWN_EVENTS = KNOWN_EVENTS;
