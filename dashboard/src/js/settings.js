// =============================================================================
// Settings Page
// =============================================================================

registerPage('settings', {
  render() {
    return `
      <div class="page-header">
        <h2>Settings</h2>
        <p>Configure server paths, ports, and RCON passwords</p>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>CS2 Server Directory</h3>
        </div>
        <div class="form-group">
          <label>Path to CS2 dedicated server installation</label>
          <div class="flex gap-8">
            <input type="text" class="form-input" id="setting-serverDir" placeholder="C:\\cs2-server" style="flex:1">
            <button class="btn btn-secondary" id="browse-serverDir">Browse</button>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Server 1</h3>
        </div>
        <div class="form-row">
          <div class="form-group" style="flex:2">
            <label>Hostname</label>
            <input type="text" class="form-input" id="setting-server1Hostname" placeholder="CS2 Tournament Server 1">
          </div>
          <div class="form-group">
            <label>Server Password</label>
            <input type="password" class="form-input" id="setting-server1Password" placeholder="empty = public">
          </div>
        </div>
        <div class="form-row-3">
          <div class="form-group">
            <label>Game Port</label>
            <input type="number" class="form-input" id="setting-server1Port" value="27015">
          </div>
          <div class="form-group">
            <label>GOTV Port</label>
            <input type="number" class="form-input" id="setting-server1TvPort" value="27020">
          </div>
          <div class="form-group">
            <label>RCON Password</label>
            <input type="password" class="form-input" id="setting-server1Rcon" placeholder="rcon password">
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Server 2</h3>
        </div>
        <div class="form-row">
          <div class="form-group" style="flex:2">
            <label>Hostname</label>
            <input type="text" class="form-input" id="setting-server2Hostname" placeholder="CS2 Tournament Server 2">
          </div>
          <div class="form-group">
            <label>Server Password</label>
            <input type="password" class="form-input" id="setting-server2Password" placeholder="empty = public">
          </div>
        </div>
        <div class="form-row-3">
          <div class="form-group">
            <label>Game Port</label>
            <input type="number" class="form-input" id="setting-server2Port" value="27025">
          </div>
          <div class="form-group">
            <label>GOTV Port</label>
            <input type="number" class="form-input" id="setting-server2TvPort" value="27030">
          </div>
          <div class="form-group">
            <label>RCON Password</label>
            <input type="password" class="form-input" id="setting-server2Rcon" placeholder="rcon password">
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Webhook Receiver</h3>
        </div>
        <div class="form-group">
          <label>Local webhook port (for get5 events)</label>
          <input type="number" class="form-input" id="setting-webhookPort" value="27080" style="width:150px">
        </div>
      </div>

      <div class="btn-group mt-16">
        <button class="btn btn-primary" id="save-settings">Save Settings</button>
        <button class="btn btn-secondary" id="reset-settings">Reset to Defaults</button>
      </div>

      <div id="settings-alert" class="mt-16"></div>
    `;
  },

  async init() {
    const settings = await window.api.config.getAll();

    // Populate fields
    const fields = ['serverDir', 'server1Port', 'server1TvPort', 'server1Rcon',
                     'server1Hostname', 'server1Password',
                     'server2Port', 'server2TvPort', 'server2Rcon',
                     'server2Hostname', 'server2Password', 'webhookPort'];
    for (const f of fields) {
      const el = document.getElementById(`setting-${f}`);
      if (el && settings[f] !== undefined && settings[f] !== '') {
        el.value = settings[f];
      }
    }

    document.getElementById('browse-serverDir').onclick = async () => {
      const folder = await window.api.dialog.selectFolder();
      if (folder) {
        document.getElementById('setting-serverDir').value = folder;
      }
    };

    document.getElementById('save-settings').onclick = async () => {
      for (const f of fields) {
        const el = document.getElementById(`setting-${f}`);
        if (!el) continue;
        let val = el.value;
        if (el.type === 'number') val = parseInt(val) || 0;
        await window.api.config.set(f, val);
      }
      showToast('Settings saved!', 'success');
    };

    document.getElementById('reset-settings').onclick = async () => {
      const defaults = {
        serverDir: '', server1Port: 27015, server1TvPort: 27020, server1Rcon: '',
        server1Hostname: '', server1Password: '',
        server2Port: 27025, server2TvPort: 27030, server2Rcon: '',
        server2Hostname: '', server2Password: '', webhookPort: 27080
      };
      for (const [k, v] of Object.entries(defaults)) {
        await window.api.config.set(k, v);
        const el = document.getElementById(`setting-${k}`);
        if (el) el.value = v;
      }
      showToast('Settings reset to defaults', 'info');
    };
  }
});
