const express = require('express');
const EventEmitter = require('events');

class WebhookServer extends EventEmitter {
  /**
   * @param {object} [options]
   * @param {(event: object) => object} [options.decorate] enrich each incoming
   *        event (e.g. tag the server instance by matchid) before it is
   *        stored and emitted.
   * @param {() => string} [options.getSecret] shared secret; when provided,
   *        POSTs must carry it in X-Dashboard-Key (the dashboard sets that
   *        header on the server via matchzy_remote_log_header_* at load).
   */
  constructor(options = {}) {
    super();
    this.app = null;
    this.server = null;
    this.running = false;
    this.recentEvents = [];
    this.maxEvents = 200;
    this.decorate = options.decorate || null;
    this.getSecret = options.getSecret || null;
    this.port = null;
    this.host = null;
  }

  async start(port, host = '127.0.0.1') {
    if (this.running) return;

    this.app = express();
    this.app.use(express.json());

    // MatchZy's get5-compatible event system POSTs events here
    // (matchzy_remote_log_url — set automatically on match load).
    this.app.post('/events', (req, res) => {
      // Shared-secret check: anything on the network (or another local
      // process) can reach this port — only accept events from servers the
      // dashboard configured. Mandatory when bound beyond localhost.
      if (this.getSecret) {
        const expected = this.getSecret();
        if (expected && req.get('X-Dashboard-Key') !== expected) {
          res.status(401).json({ error: 'bad or missing X-Dashboard-Key' });
          return;
        }
      }
      let event = {
        timestamp: new Date().toISOString(),
        ...(req.body && typeof req.body === 'object' ? req.body : { raw: String(req.body) })
      };
      if (this.decorate) {
        try { event = this.decorate(event) || event; } catch { /* keep undecorated */ }
      }
      this.recentEvents.unshift(event);
      if (this.recentEvents.length > this.maxEvents) {
        this.recentEvents = this.recentEvents.slice(0, this.maxEvents);
      }
      this.emit('event', event);
      res.json({ status: 'ok' });
    });

    // Health check
    this.app.get('/health', (_, res) => {
      res.json({ status: 'running', events: this.recentEvents.length });
    });

    return new Promise((resolve, reject) => {
      this.server = this.app.listen(port, host, () => {
        this.running = true;
        this.port = port;
        this.host = host;
        resolve();
      });
      this.server.on('error', reject);
    });
  }

  stop() {
    if (this.server) {
      this.server.close();
      this.server = null;
    }
    this.running = false;
    this.port = null;
    this.host = null;
  }

  isRunning() {
    return this.running;
  }

  getRecentEvents() {
    return this.recentEvents;
  }
}

module.exports = WebhookServer;
