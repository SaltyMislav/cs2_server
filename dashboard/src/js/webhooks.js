// =============================================================================
// Webhooks Page - Configure and monitor get5 webhooks
// =============================================================================

registerPage('webhooks', {
  _interval: null,

  render() {
    return `
      <div class="page-header">
        <h2>Webhooks</h2>
        <p>Configure get5 webhook event receiver</p>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Local Webhook Receiver</h3>
          <div class="server-status">
            <span class="status-dot" id="webhook-status-dot"></span>
            <span class="status-text" id="webhook-status-text">Stopped</span>
          </div>
        </div>
        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">
          Runs a local HTTP server that receives get5 match events. Configure get5 to send events to this URL.
        </p>
        <div class="btn-group mb-16">
          <button class="btn btn-success btn-sm" id="webhook-start">Start Receiver</button>
          <button class="btn btn-danger btn-sm" id="webhook-stop">Stop Receiver</button>
        </div>
        <div class="alert alert-info">
          <strong>get5.cfg setting:</strong><br>
          <code style="font-family:var(--font-mono)">get5_remote_log_url "http://localhost:<span id="webhook-port-display">27080</span>/events"</code>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>External Webhook (Optional)</h3>
        </div>
        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">
          Forward events to an external API (e.g., tournament platform, Discord bot).
        </p>
        <div class="form-group">
          <label>Webhook URL</label>
          <input type="text" class="form-input" id="ext-webhook-url" placeholder="https://your-api.com/get5/events">
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Auth Header Key</label>
            <input type="text" class="form-input" id="ext-webhook-header-key" placeholder="Authorization">
          </div>
          <div class="form-group">
            <label>Auth Header Value</label>
            <input type="text" class="form-input" id="ext-webhook-header-value" placeholder="Bearer YOUR_API_KEY">
          </div>
        </div>
        <button class="btn btn-secondary btn-sm" id="save-ext-webhook">Save External Webhook</button>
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
          <div class="empty-state"><p>No events received yet. Start the webhook receiver and load a match.</p></div>
        </div>
      </div>
    `;
  },

  async init() {
    document.getElementById('webhook-start').onclick = () => this.startReceiver();
    document.getElementById('webhook-stop').onclick = () => this.stopReceiver();
    document.getElementById('refresh-events').onclick = () => this.loadEvents();
    document.getElementById('save-ext-webhook').onclick = () => this.saveExtWebhook();

    // Load saved settings
    const port = await window.api.config.get('webhookPort');
    document.getElementById('webhook-port-display').textContent = port;

    const extUrl = await window.api.config.get('extWebhookUrl') || '';
    const extKey = await window.api.config.get('extWebhookHeaderKey') || '';
    const extVal = await window.api.config.get('extWebhookHeaderValue') || '';
    document.getElementById('ext-webhook-url').value = extUrl;
    document.getElementById('ext-webhook-header-key').value = extKey;
    document.getElementById('ext-webhook-header-value').value = extVal;

    // Check current status
    const running = await window.api.webhook.isRunning();
    this.updateStatus(running);

    // Listen for live events
    window.api.webhook.onEvent((event) => this.addEvent(event));

    await this.loadEvents();
  },

  async startReceiver() {
    const result = await window.api.webhook.start();
    if (result.success) {
      showToast(`Webhook receiver started on port ${result.port}`, 'success');
      this.updateStatus(true);
    } else {
      showToast('Failed to start webhook receiver', 'danger');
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
      const type = e.event || e.type || 'unknown';
      const time = e.timestamp ? new Date(e.timestamp).toLocaleTimeString() : '--';
      const details = escapeHtml(JSON.stringify(e, null, 2));
      return `
        <div class="event-item">
          <div class="flex-between">
            <span class="event-type">${escapeHtml(type)}</span>
            <span class="event-time">${time}</span>
          </div>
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

    const type = event.event || event.type || 'unknown';
    const time = event.timestamp ? new Date(event.timestamp).toLocaleTimeString() : '--';
    const div = document.createElement('div');
    div.className = 'event-item';
    div.innerHTML = `
      <div class="flex-between">
        <span class="event-type">${escapeHtml(type)}</span>
        <span class="event-time">${time}</span>
      </div>
    `;
    container.prepend(div);
  },

  async saveExtWebhook() {
    const url = document.getElementById('ext-webhook-url').value;
    const key = document.getElementById('ext-webhook-header-key').value;
    const val = document.getElementById('ext-webhook-header-value').value;
    await window.api.config.set('extWebhookUrl', url);
    await window.api.config.set('extWebhookHeaderKey', key);
    await window.api.config.set('extWebhookHeaderValue', val);
    showToast('External webhook settings saved. Update get5.cfg accordingly.', 'success');
  }
});
