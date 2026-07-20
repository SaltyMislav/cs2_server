// =============================================================================
// Webhooks Page - Configure and monitor MatchZy match events
// =============================================================================

registerPage('webhooks', {
  _interval: null,

  // Event types the external forwarder can send (checkbox per type).
  _EVENT_TYPES: [
    { id: 'series_start', label: 'Series start' },
    { id: 'going_live', label: 'Going live' },
    { id: 'round_end', label: 'Round end' },
    { id: 'map_result', label: 'Map result' },
    { id: 'series_end', label: 'Series end' }
  ],
  _DEFAULT_EVENTS: ['series_start', 'going_live', 'map_result', 'series_end'],

  render() {
    return `
      <div class="page-header">
        <h2>Webhooks</h2>
        <p>Live MatchZy match events — feed the scoreboard, or forward to Discord and tournament platforms</p>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Local Event Receiver</h3>
          <div class="server-status">
            <span class="status-dot" id="webhook-status-dot"></span>
            <span class="status-text" id="webhook-status-text">Stopped</span>
          </div>
        </div>
        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">
          Receives MatchZy match events over HTTP. The dashboard wires this up automatically:
          loading a match sets <code style="font-family:var(--font-mono)">matchzy_remote_log_url</code>
          on the server and starts the receiver if needed — no manual config required.
        </p>
        <div class="btn-group mb-16">
          <button class="btn btn-success btn-sm" id="webhook-start">Start Receiver</button>
          <button class="btn btn-danger btn-sm" id="webhook-stop">Stop Receiver</button>
        </div>
        <div class="form-group" style="margin-bottom:12px">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer">
            <input type="checkbox" id="webhook-autostart">
            <span>Start automatically when the dashboard launches</span>
          </label>
        </div>
        <div class="alert alert-info">
          <strong>Loading a match from another tool?</strong> Point MatchZy at the receiver yourself:<br>
          <code style="font-family:var(--font-mono)">matchzy_remote_log_url "http://127.0.0.1:<span id="webhook-port-display">27080</span>/events"</code>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>External Forwarder (Optional)</h3>
        </div>
        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">
          Forward selected events to an external URL. A <strong>Discord webhook URL</strong> gets
          formatted score embeds; any other URL receives the raw event JSON (tournament
          platforms, custom bots).
        </p>
        <div class="form-group">
          <label>Webhook URL</label>
          <input type="text" class="form-input" id="ext-webhook-url" placeholder="https://discord.com/api/webhooks/… or https://your-api.com/events">
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Auth Header Key (optional, non-Discord)</label>
            <input type="text" class="form-input" id="ext-webhook-header-key" placeholder="Authorization">
          </div>
          <div class="form-group">
            <label>Auth Header Value</label>
            <input type="text" class="form-input" id="ext-webhook-header-value" placeholder="Bearer YOUR_API_KEY">
          </div>
        </div>
        <div class="form-group">
          <label>Events to forward</label>
          <div id="ext-webhook-events" style="display:flex;gap:16px;flex-wrap:wrap">
            ${this._EVENT_TYPES.map(t => `
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:13px">
                <input type="checkbox" data-event-type="${t.id}"><span>${t.label}</span>
              </label>`).join('')}
          </div>
        </div>
        <div class="btn-group">
          <button class="btn btn-primary btn-sm" id="save-ext-webhook">Save Forwarder</button>
          <button class="btn btn-secondary btn-sm" id="test-ext-webhook">Send Test Event</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Recent Events</h3>
          <div class="btn-group">
            <button class="btn btn-secondary btn-sm" id="refresh-events">Refresh</button>
            <span class="text-muted" style="font-size:12px" id="event-count">0 events</span>
          </div>
        </div>
        <div id="webhook-event-list" style="max-height:400px;overflow-y:auto">
          <div class="empty-state"><p>No events received yet. Load a match — events flow automatically.</p></div>
        </div>
      </div>
    `;
  },

  async init() {
    document.getElementById('webhook-start').onclick = () => this.startReceiver();
    document.getElementById('webhook-stop').onclick = () => this.stopReceiver();
    document.getElementById('refresh-events').onclick = () => this.loadEvents();
    document.getElementById('save-ext-webhook').onclick = () => this.saveExtWebhook();
    document.getElementById('test-ext-webhook').onclick = () => this.testExtWebhook();

    const autostart = document.getElementById('webhook-autostart');
    autostart.checked = !!(await window.api.config.get('webhookEnabled'));
    autostart.onchange = async () => {
      const result = await window.api.config.set('webhookEnabled', autostart.checked);
      if (result && result.success === false) {
        showToast(`Save failed: ${result.error}`, 'danger');
        return;
      }
      showToast(autostart.checked
        ? 'Receiver will start with the dashboard'
        : 'Receiver auto-start disabled (match loads still start it on demand)', 'info');
    };

    // Load saved settings
    const port = await window.api.config.get('webhookPort');
    document.getElementById('webhook-port-display').textContent = port;

    const extUrl = await window.api.config.get('extWebhookUrl') || '';
    const extKey = await window.api.config.get('extWebhookHeaderKey') || '';
    const extVal = await window.api.config.get('extWebhookHeaderValue') || '';
    const extEvents = await window.api.config.get('extWebhookEvents') || this._DEFAULT_EVENTS;
    document.getElementById('ext-webhook-url').value = extUrl;
    document.getElementById('ext-webhook-header-key').value = extKey;
    document.getElementById('ext-webhook-header-value').value = extVal;
    for (const box of document.querySelectorAll('#ext-webhook-events input[data-event-type]')) {
      box.checked = extEvents.includes(box.dataset.eventType);
    }

    // Check current status
    const running = await window.api.webhook.isRunning();
    this.updateStatus(running);

    // Listen for live events + forwarder failures
    window.api.webhook.onEvent((event) => this.addEvent(event));
    window.api.webhook.onNotifierStatus((status) => {
      if (!status.ok) {
        showToast(`External forwarder failed (${status.type}): ${status.error}`, 'danger');
      }
    });

    await this.loadEvents();
  },

  async startReceiver() {
    const result = await window.api.webhook.start();
    if (result.success) {
      showToast(`Webhook receiver started on port ${result.port}`, 'success');
      this.updateStatus(true);
    } else {
      showToast(`Failed to start webhook receiver: ${result.error || 'unknown error'}`, 'danger');
    }
  },

  async stopReceiver() {
    await window.api.webhook.stop();
    showToast('Webhook receiver stopped', 'info');
    this.updateStatus(false);
  },

  updateStatus(running) {
    const dot = document.getElementById('webhook-status-dot');
    const text = document.getElementById('webhook-status-text');
    if (running) {
      dot.classList.add('running');
      text.textContent = 'Running';
      text.style.color = 'var(--success)';
    } else {
      dot.classList.remove('running');
      text.textContent = 'Stopped';
      text.style.color = 'var(--danger)';
    }
  },

  _eventHeaderHtml(event) {
    const type = event.event || event.type || 'unknown';
    const time = event.timestamp ? new Date(event.timestamp).toLocaleTimeString() : '--';
    const inst = event.instance != null
      ? `<span class="text-muted" style="font-size:11px;margin-left:8px">S${escapeHtml(event.instance)}</span>`
      : '';
    return `
      <div class="flex-between">
        <span><span class="event-type">${escapeHtml(type)}</span>${inst}</span>
        <span class="event-time">${time}</span>
      </div>
    `;
  },

  async loadEvents() {
    const events = await window.api.webhook.getEvents();
    const container = document.getElementById('webhook-event-list');
    const count = document.getElementById('event-count');

    count.textContent = `${events.length} events`;

    if (events.length === 0) {
      container.innerHTML = '<div class="empty-state"><p>No events received yet.</p></div>';
      return;
    }

    container.innerHTML = events.slice(0, 100).map(e => {
      const details = escapeHtml(JSON.stringify(e, null, 2));
      return `
        <div class="event-item">
          ${this._eventHeaderHtml(e)}
          <details style="margin-top:4px">
            <summary style="font-size:11px;color:var(--text-muted);cursor:pointer">Details</summary>
            <pre style="font-family:var(--font-mono);font-size:11px;color:var(--text-secondary);margin-top:4px;white-space:pre-wrap">${details}</pre>
          </details>
        </div>
      `;
    }).join('');
  },

  addEvent(event) {
    const container = document.getElementById('webhook-event-list');
    if (!container) return;
    if (container.querySelector('.empty-state')) {
      container.innerHTML = '';
    }
    const count = document.getElementById('event-count');
    const current = parseInt(count.textContent) || 0;
    count.textContent = `${current + 1} events`;

    const div = document.createElement('div');
    div.className = 'event-item';
    div.innerHTML = this._eventHeaderHtml(event);
    container.prepend(div);
  },

  _collectExtSettings() {
    return {
      url: document.getElementById('ext-webhook-url').value.trim(),
      key: document.getElementById('ext-webhook-header-key').value.trim(),
      val: document.getElementById('ext-webhook-header-value').value.trim(),
      events: [...document.querySelectorAll('#ext-webhook-events input[data-event-type]:checked')]
        .map(b => b.dataset.eventType)
    };
  },

  async saveExtWebhook() {
    const s = this._collectExtSettings();
    await window.api.config.set('extWebhookUrl', s.url);
    await window.api.config.set('extWebhookHeaderKey', s.key);
    await window.api.config.set('extWebhookHeaderValue', s.val);
    await window.api.config.set('extWebhookEvents', s.events);
    if (!s.url) {
      showToast('Forwarder disabled (no URL set)', 'info');
    } else {
      showToast('Forwarder saved — events flow as soon as a match produces them', 'success');
    }
  },

  async testExtWebhook() {
    // Save first so the test uses what's on screen, not stale settings.
    await this.saveExtWebhook();
    const s = this._collectExtSettings();
    if (!s.url) return;
    const btn = document.getElementById('test-ext-webhook');
    btn.disabled = true;
    btn.textContent = 'Sending…';
    const result = await window.api.webhook.sendTest();
    btn.disabled = false;
    btn.textContent = 'Send Test Event';
    if (result.success) {
      showToast(result.discord
        ? 'Test event sent — check the Discord channel for the embed'
        : 'Test event sent (HTTP 2xx from the endpoint)', 'success');
    } else {
      showToast(`Test failed: ${result.error}`, 'danger');
    }
  }
});
