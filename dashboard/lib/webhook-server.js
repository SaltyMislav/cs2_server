const express = require('express');
const EventEmitter = require('events');

class WebhookServer extends EventEmitter {
  constructor() {
    super();
    this.app = null;
    this.server = null;
    this.running = false;
    this.recentEvents = [];
    this.maxEvents = 200;
  }

  async start(port = 27080) {
    if (this.running) return;

    this.app = express();
    this.app.use(express.json());

    // get5 sends events here
    this.app.post('/events', (req, res) => {
      const event = {
        timestamp: new Date().toISOString(),
        ...req.body
      };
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
      this.server = this.app.listen(port, '127.0.0.1', () => {
        this.running = true;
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
  }

  isRunning() {
    return this.running;
  }

  getRecentEvents() {
    return this.recentEvents;
  }
}

module.exports = WebhookServer;
