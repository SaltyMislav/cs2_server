// =============================================================================
// Settings Page
// =============================================================================

registerPage('settings', {
  render() {
    return `
      <div class="page-header">
        <h2>Settings</h2>
        <p>Server paths, ports, and passwords — saved directly to config.json, shared with the scripts</p>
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
            <input type="number" class="form-input" id="setting-server1Port">
          </div>
          <div class="form-group">
            <label>GOTV Port</label>
            <input type="number" class="form-input" id="setting-server1TvPort">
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
            <input type="number" class="form-input" id="setting-server2Port">
          </div>
          <div class="form-group">
            <label>GOTV Port</label>
            <input type="number" class="form-input" id="setting-server2TvPort">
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
          <input type="number" class="form-input" id="setting-webhookPort" style="width:150px">
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Data & Backup</h3>
        </div>
        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">
          Config, match configs, and teams live in the data folder. Export bundles
          config.json + the team library into one file; import it on another machine
          to clone this setup.
        </p>
        <div class="btn-group">
          <button class="btn btn-secondary" id="open-data-folder">Open Data Folder</button>
          <button class="btn btn-secondary" id="export-config">Export Config</button>
          <button class="btn btn-secondary" id="import-config">Import Config</button>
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
      let firstError = null;
      for (const f of fields) {
        const el = document.getElementById(`setting-${f}`);
        if (!el) continue;
        let val = el.value;
        if (el.type === 'number') val = parseInt(val) || 0;
        const result = await window.api.config.set(f, val);
        if (result && result.success === false && !firstError) {
          firstError = result.error;
        }
      }
      if (firstError) {
        showToast(`Save failed: ${firstError}`, 'danger');
      } else {
        showToast('Settings saved to config.json', 'success');
      }
    };

    document.getElementById('open-data-folder').onclick = () => {
      window.api.app.openDataDir();
    };

    document.getElementById('export-config').onclick = async () => {
      const result = await window.api.app.exportConfig();
      if (result.success) {
        showToast(`Config exported to ${result.path}`, 'success');
      } else if (!result.canceled) {
        showToast(`Export failed: ${result.error}`, 'danger');
      }
    };

    document.getElementById('import-config').onclick = async () => {
      const proceed = await showConfirm(
        'Importing replaces config.json (paths, ports, passwords, admins) and the team library on this machine. Continue?',
        { title: 'Import config', confirmLabel: 'Import', danger: true }
      );
      if (!proceed) return;
      const result = await window.api.app.importConfig();
      if (result.success) {
        showToast('Config imported — reloading…', 'success');
        setTimeout(() => location.reload(), 800);
      } else if (!result.canceled) {
        showToast(`Import failed: ${result.error}`, 'danger');
      }
    };

    document.getElementById('reset-settings').onclick = async () => {
      // Reload all settings from config store (seeded from config.json)
      const current = await window.api.config.getAll();
      for (const f of fields) {
        const el = document.getElementById(`setting-${f}`);
        if (el && current[f] !== undefined) {
          el.value = current[f];
        }
      }
      showToast('Settings reloaded from config', 'info');
    };
  }
});
