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
          <h3>Network Mode</h3>
        </div>
        <div class="form-group">
          <label>Where players connect from</label>
          <select class="form-select" id="setting-lanMode" style="width:320px">
            <option value="1">LAN only (sv_lan 1)</option>
            <option value="0">Internet (sv_lan 0 — requires a GSLT per server)</option>
          </select>
        </div>
        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:0">
          Internet mode registers each server with Steam so players outside your network can
          connect. Every server needs its own free GSLT token (App ID 730) from
          <strong>steamcommunity.com/dev/managegameservers</strong>, and the game + GOTV UDP
          ports must be forwarded on your router. Applies on next server start.
        </p>
      </div>

      <div id="settings-servers"><!-- one card per configured server --></div>

      <div class="btn-group" style="margin-bottom:16px">
        <button class="btn btn-secondary" id="settings-add-server">＋ Add Server</button>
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
          <h3>Crash Watchdog</h3>
        </div>
        <div class="form-group">
          <label>When a running server disappears</label>
          <select class="form-select" id="setting-autoRestart" style="width:420px">
            <option value="0">Ask first — persistent alert with a Restart &amp; restore button</option>
            <option value="1">Auto-restart — bring it back and reload the match unattended</option>
          </select>
        </div>
        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">
          The dashboard checks every 15 seconds that servers it started are still up. After a
          restart it reloads the match that was on the server and offers the newest round
          backup so play can resume where it stopped.
        </p>
        <div class="form-group">
          <label>When a series ends on a server with queued matches</label>
          <select class="form-select" id="setting-autoAdvanceQueue" style="width:420px">
            <option value="0">Ask first — toast with a Load Next button</option>
            <option value="1">Auto-advance — load the next queued match after 20s</option>
          </select>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Map Pool</h3>
          <select class="form-select" id="mappool-mode" style="width:320px">
            <option value="active">Follow CS2 Active Duty (automatic)</option>
            <option value="custom">Custom list</option>
          </select>
        </div>
        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px" id="mappool-hint">
          Used by the match builder and the round generator. Active Duty mode tracks the
          official competitive pool — it updates automatically when Valve rotates maps.
        </p>
        <div id="mappool-active-view">
          <div style="font-size:12px;color:var(--text-muted);margin-bottom:4px">Active Duty (5v5)</div>
          <div class="map-pool-grid" id="mappool-active-list"></div>
          <div style="font-size:12px;color:var(--text-muted);margin:10px 0 4px">Wingman (2v2)</div>
          <div class="map-pool-grid" id="mappool-wingman-list"></div>
        </div>
        <div id="mappool-custom-view" class="hidden">
          <div class="map-pool-grid" id="mappool-custom-list"></div>
          <div class="flex gap-8 mt-8" style="align-items:center">
            <input type="text" class="form-input" id="mappool-add-name" placeholder="de_cache or workshop map name" style="width:280px">
            <button class="btn btn-secondary btn-sm" id="mappool-add">＋ Add Map</button>
          </div>
        </div>
        <div class="btn-group mt-8">
          <button class="btn btn-primary" id="save-mappool">Save Map Pool</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Match Rules</h3>
          <select class="form-select" id="rules-preset" style="width:180px" title="Preset — fills the fields below; save to apply">
          </select>
        </div>
        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">
          Deployed to every server as MatchZy's managed config (applied on server start; running
          servers re-exec it on save — pause limits take effect at the next going-live).
          Presets are starting points; anything you change is saved as-is.
        </p>
        <div class="form-row-3">
          <div class="form-group">
            <label>Tactical pauses per team</label>
            <input type="number" class="form-input" id="rules-tacticalPauses" min="0" max="10">
          </div>
          <div class="form-group">
            <label>Pause length (seconds)</label>
            <input type="number" class="form-input" id="rules-tacticalPauseTime" min="10" max="300">
          </div>
          <div class="form-group">
            <label>Players required to !ready</label>
            <input type="number" class="form-input" id="rules-minReadyRequired" min="1" max="10">
          </div>
        </div>
        <div class="form-row-3">
          <div class="form-group">
            <label>Knife round</label>
            <select class="form-select" id="rules-knifeRound"><option value="1">On</option><option value="0">Off</option></select>
          </div>
          <div class="form-group">
            <label>Roster whitelist</label>
            <select class="form-select" id="rules-whitelistEnabled" title="Only players in the match config / whitelist.cfg may join"><option value="0">Off</option><option value="1">On</option></select>
          </div>
          <div class="form-group">
            <label>Damage report in chat</label>
            <select class="form-select" id="rules-damageReport"><option value="1">On</option><option value="0">Off</option></select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group" style="flex:2">
            <label>Demo filename format</label>
            <input type="text" class="form-input" id="rules-demoNameFormat"
                   placeholder="{TIME}_{MATCH_ID}_{MAP}_{TEAM1}_vs_{TEAM2}">
          </div>
          <div class="form-group">
            <label>!stop command (round revert by vote)</label>
            <select class="form-select" id="rules-stopCommand"><option value="0">Off</option><option value="1">On</option></select>
          </div>
        </div>
        <div class="btn-group">
          <button class="btn btn-primary" id="save-rules">Save Rules</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Admins & Roles</h3>
          <button class="btn btn-primary btn-sm" id="add-admin">＋ Add Admin</button>
        </div>
        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:12px">
          Admins apply to every server. <strong>Head Admin</strong> has full access,
          <strong>Match Admin</strong> can manage matches (pause, restore, kick, change map),
          <strong>Observer</strong> can only change maps (camera operators). Pick Custom to set
          flags by hand. Saved to config.json, deployed to the server files, and reloaded on
          running servers automatically.
        </p>
        <div id="admins-list"></div>
        <div class="btn-group mt-8">
          <button class="btn btn-primary" id="save-admins">Save Admins</button>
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

  _instances: [],
  _admins: [],

  // Role presets matching the config.example.json templates. Flags/immunity
  // land in config.json; the deploy step maps them onto MatchZy and
  // CounterStrikeSharp admin files.
  _ADMIN_ROLES: [
    { id: 'head', label: 'Head Admin', flags: 'z', immunity: 99 },
    { id: 'match', label: 'Match Admin', flags: 'bcdghi', immunity: 50 },
    { id: 'observer', label: 'Observer', flags: 'g', immunity: 10 },
    { id: 'custom', label: 'Custom', flags: '', immunity: 0 }
  ],

  _roleFor(admin) {
    const flags = String(admin.flags || '');
    const immunity = parseInt(admin.immunity, 10) || 0;
    const preset = this._ADMIN_ROLES.find(
      r => r.id !== 'custom' && r.flags === flags && r.immunity === immunity
    );
    return preset ? preset.id : 'custom';
  },

  _adminRowHtml(a, i) {
    const role = this._roleFor(a);
    const roleOpts = this._ADMIN_ROLES.map(
      r => `<option value="${r.id}"${r.id === role ? ' selected' : ''}>${r.label}</option>`
    ).join('');
    return `
      <div class="admin-row" data-idx="${i}">
        <input type="text" class="form-input" data-field="steamId" placeholder="76561198… or profile URL"
               value="${escapeHtml(a.steamId)}" style="flex:2">
        <input type="text" class="form-input" data-field="comment" placeholder="Name"
               value="${escapeHtml(a.comment)}" style="flex:1.5">
        <select class="form-select" data-field="role" style="flex:1.1">${roleOpts}</select>
        <input type="text" class="form-input" data-field="flags" title="Admin flags (z = root)"
               value="${escapeHtml(a.flags)}" style="flex:0.7"${role === 'custom' ? '' : ' disabled'}>
        <input type="number" class="form-input" data-field="immunity" title="Immunity — higher outranks lower"
               value="${parseInt(a.immunity, 10) || 0}" min="0" max="100" style="width:74px">
        <button class="btn btn-danger btn-sm" data-del="${i}" title="Remove this admin">✕</button>
      </div>`;
  },

  renderAdmins() {
    const container = document.getElementById('admins-list');
    if (!container) return;
    if (this._admins.length === 0) {
      container.innerHTML = '<div class="empty-state"><p>No admins yet — click ＋ Add Admin.</p></div>';
      return;
    }
    container.innerHTML = `
      <div class="admin-row admin-row-head">
        <span style="flex:2">SteamID64</span>
        <span style="flex:1.5">Name</span>
        <span style="flex:1.1">Role</span>
        <span style="flex:0.7">Flags</span>
        <span style="width:74px">Immunity</span>
        <span style="width:28px"></span>
      </div>
      ${this._admins.map((a, i) => this._adminRowHtml(a, i)).join('')}`;
  },

  async loadAdmins() {
    this._admins = (await window.api.admins.list()).map(a => ({
      steamId: String(a.steamId || ''),
      comment: String(a.comment || ''),
      flags: String(a.flags || ''),
      immunity: parseInt(a.immunity, 10) || 0
    }));
    this.renderAdmins();
  },

  async saveAdmins() {
    const sidRe = /7656119\d{10}/;
    const clean = [];
    const problems = [];
    for (const a of this._admins) {
      const raw = String(a.steamId || '').trim();
      if (!raw) continue; // blank rows are dropped silently
      const m = raw.match(sidRe);
      if (!m) {
        problems.push(`"${raw}" is not a SteamID64 or profile URL`);
        continue;
      }
      if (clean.some(c => c.steamId === m[0])) {
        problems.push(`Duplicate admin: ${m[0]}`);
        continue;
      }
      clean.push({
        steamId: m[0],
        comment: a.comment.trim(),
        flags: a.flags.trim() || 'z',
        immunity: parseInt(a.immunity, 10) || 0
      });
    }
    if (problems.length > 0) {
      const proceed = await showConfirm(
        `- ${problems.join('\n- ')}\n\nSave the valid entries and drop these?`,
        { title: 'Admin list has problems', confirmLabel: 'Save valid entries' }
      );
      if (!proceed) return;
    }
    const result = await window.api.admins.save(clean);
    if (result.success) {
      let msg = `${clean.length} admin(s) saved to config.json`;
      if (result.deployed) msg += ' and deployed to the server';
      if (result.reloaded && result.reloaded.length) {
        msg += `; reloaded live on server ${result.reloaded.join(', ')}`;
      }
      showToast(msg, 'success');
      this._admins = clean;
      this.renderAdmins();
    } else {
      showToast(`Save failed: ${result.error}`, 'danger');
    }
  },

  // All flat settings keys currently shown on the page.
  _fields() {
    return [
      'serverDir',
      'lanMode',
      'autoRestart',
      'autoAdvanceQueue',
      ...this._instances.flatMap(inst => [
        `server${inst}Port`, `server${inst}TvPort`, `server${inst}Rcon`,
        `server${inst}Hostname`, `server${inst}Password`, `server${inst}Gslt`
      ]),
      'webhookPort'
    ];
  },

  // Booleans stored in config.json but shown as '1'/'0' selects.
  _BOOL_FIELDS: ['lanMode', 'autoRestart', 'autoAdvanceQueue'],

  _serverCardHtml(inst) {
    return `
      <div class="card">
        <div class="card-header">
          <h3>Server ${inst}</h3>
          <button class="btn btn-danger btn-sm" data-remove-server="${inst}" title="Remove this server from the dashboard">Remove</button>
        </div>
        <div class="form-row">
          <div class="form-group" style="flex:2">
            <label>Hostname</label>
            <input type="text" class="form-input" id="setting-server${inst}Hostname" placeholder="CS2 Tournament Server ${inst}">
          </div>
          <div class="form-group">
            <label>Server Password</label>
            <input type="password" class="form-input" id="setting-server${inst}Password" placeholder="empty = public">
          </div>
        </div>
        <div class="form-row-3">
          <div class="form-group">
            <label>Game Port</label>
            <input type="number" class="form-input" id="setting-server${inst}Port">
          </div>
          <div class="form-group">
            <label>GOTV Port</label>
            <input type="number" class="form-input" id="setting-server${inst}TvPort">
          </div>
          <div class="form-group">
            <label>RCON Password</label>
            <input type="password" class="form-input" id="setting-server${inst}Rcon" placeholder="rcon password">
          </div>
        </div>
        <div class="form-group">
          <label>GSLT Token (needed for Internet mode)</label>
          <input type="text" class="form-input" id="setting-server${inst}Gslt"
                 placeholder="from steamcommunity.com/dev/managegameservers — App ID 730, one per server">
        </div>
      </div>
    `;
  },

  // Rebuild the per-server cards from the live instance list and fill in
  // current values. Re-run after add/remove.
  async renderServerCards() {
    this._instances = await getInstances();
    document.getElementById('settings-servers').innerHTML =
      this._instances.map(inst => this._serverCardHtml(inst)).join('');
    await this.populateFields();
  },

  async populateFields() {
    const settings = await window.api.config.getAll();
    for (const f of this._fields()) {
      const el = document.getElementById(`setting-${f}`);
      if (!el || settings[f] === undefined || settings[f] === '') continue;
      // Booleans live in config.json as true/false; the selects use '1'/'0'
      el.value = this._BOOL_FIELDS.includes(f) ? (settings[f] ? '1' : '0') : settings[f];
    }
  },

  // ---------------------------------------------------------------------------
  // Match rules (managed MatchZy ruleset)
  // ---------------------------------------------------------------------------
  _RULE_FIELDS: ['tacticalPauses', 'tacticalPauseTime', 'minReadyRequired',
                 'knifeRound', 'whitelistEnabled', 'damageReport', 'stopCommand',
                 'demoNameFormat'],
  _RULE_BOOLS: ['knifeRound', 'whitelistEnabled', 'damageReport', 'stopCommand'],

  _fillRuleFields(rules) {
    for (const f of this._RULE_FIELDS) {
      const el = document.getElementById(`rules-${f}`);
      if (!el || rules[f] === undefined) continue;
      el.value = this._RULE_BOOLS.includes(f) ? (rules[f] ? '1' : '0') : rules[f];
    }
  },

  _readRuleFields() {
    const rules = { preset: document.getElementById('rules-preset').value };
    for (const f of this._RULE_FIELDS) {
      const el = document.getElementById(`rules-${f}`);
      if (!el) continue;
      if (this._RULE_BOOLS.includes(f)) rules[f] = el.value === '1';
      else if (el.type === 'number') rules[f] = parseInt(el.value, 10);
      else rules[f] = el.value;
    }
    return rules;
  },

  async loadRules() {
    const { rules, presets } = await window.api.rules.get();
    this._rulePresets = presets;
    const sel = document.getElementById('rules-preset');
    sel.innerHTML = Object.entries(presets)
      .map(([id, p]) => `<option value="${id}"${id === rules.preset ? ' selected' : ''}>${escapeHtml(p.label)}</option>`)
      .join('');
    this._fillRuleFields(rules);
  },

  async saveRules() {
    const result = await window.api.rules.save(this._readRuleFields());
    if (result.success) {
      let msg = 'Match rules saved to config.json';
      if (result.deployed) msg += ' and deployed';
      if (result.reloaded && result.reloaded.length) {
        msg += `; re-exec'd live on server ${result.reloaded.join(', ')} (pauses apply at next going-live)`;
      }
      showToast(msg, 'success');
      this._fillRuleFields(result.rules); // reflect normalisation/clamping
    } else {
      showToast(`Save failed: ${result.error}`, 'danger');
    }
  },

  // ---------------------------------------------------------------------------
  // Map pool
  // ---------------------------------------------------------------------------
  _mapPool: null,      // last mapPool:get result
  _customMaps: [],     // working custom list (checked = kept on save)

  _renderMapPool() {
    const p = this._mapPool;
    if (!p) return;
    document.getElementById('mappool-mode').value = p.mode;
    document.getElementById('mappool-active-view').classList.toggle('hidden', p.mode !== 'active');
    document.getElementById('mappool-custom-view').classList.toggle('hidden', p.mode !== 'custom');

    document.getElementById('mappool-active-list').innerHTML = p.active
      .map(m => `<label class="map-checkbox" title="from ${escapeHtml(p.source)}"><input type="checkbox" checked disabled><span>${escapeHtml(m)}</span></label>`)
      .join('');
    document.getElementById('mappool-wingman-list').innerHTML = (p.wingman || [])
      .map(m => `<label class="map-checkbox" title="from ${escapeHtml(p.wingmanSource || p.source)}"><input type="checkbox" checked disabled><span>${escapeHtml(m)}</span></label>`)
      .join('');
    document.getElementById('mappool-hint').textContent = p.mode === 'custom'
      ? 'Used by the match builder and the round generator for every gamemode. Uncheck a map to drop it on save; add workshop or reserve maps by name.'
      : `Used by the match builder and the round generator — 5v5 matches use the Active Duty pool, Wingman matches the 2v2 rotation (source: ${p.source}). Both update automatically when Valve rotates maps.`;

    // Custom view: current working list, all checked; unchecking drops on save.
    document.getElementById('mappool-custom-list').innerHTML = this._customMaps
      .map(m => `<label class="map-checkbox"><input type="checkbox" value="${escapeHtml(m)}" checked><span>${escapeHtml(m)}</span></label>`)
      .join('') || '<span class="text-muted" style="font-size:12px">No maps yet — add some below (the Active Duty list is the usual starting point).</span>';
  },

  async loadMapPool() {
    this._mapPool = await window.api.mapPool.get();
    // Working custom list: saved custom maps, else seed from active for editing.
    this._customMaps = this._mapPool.custom.length > 0 ? [...this._mapPool.custom] : [...this._mapPool.active];
    this._renderMapPool();
  },

  async saveMapPool() {
    const mode = document.getElementById('mappool-mode').value;
    const kept = [...document.querySelectorAll('#mappool-custom-list input:checked')].map(c => c.value);
    const result = await window.api.mapPool.save({ mode, custom: mode === 'custom' ? kept : this._customMaps });
    if (result.success) {
      showToast(mode === 'custom'
        ? `Custom map pool saved (${result.effective.length} maps)`
        : 'Map pool follows CS2 Active Duty', 'success');
      this._mapPool = result;
      this._customMaps = result.custom.length > 0 ? [...result.custom] : [...result.active];
      this._renderMapPool();
    } else {
      showToast(`Save failed: ${result.error}`, 'danger');
    }
  },

  async init() {
    await this.renderServerCards();

    // Map pool
    await this.loadMapPool();
    document.getElementById('save-mappool').onclick = () => this.saveMapPool();
    document.getElementById('mappool-mode').addEventListener('change', () => {
      if (this._mapPool) {
        this._mapPool.mode = document.getElementById('mappool-mode').value;
        this._renderMapPool();
      }
    });
    document.getElementById('mappool-add').onclick = () => {
      const input = document.getElementById('mappool-add-name');
      const name = input.value.trim().toLowerCase();
      if (!/^[a-z0-9_]{1,64}$/.test(name)) {
        showToast('Map names are lowercase letters, digits, and underscores (e.g. de_cache)', 'danger');
        return;
      }
      if (this._customMaps.includes(name)) {
        showToast(`${name} is already in the list`, 'info');
        return;
      }
      // Keep current checkbox states, then append the new map.
      this._customMaps = [...document.querySelectorAll('#mappool-custom-list input:checked')].map(c => c.value);
      this._customMaps.push(name);
      input.value = '';
      this._renderMapPool();
    };

    // Match rules
    await this.loadRules();
    document.getElementById('save-rules').onclick = () => this.saveRules();
    document.getElementById('rules-preset').addEventListener('change', (e) => {
      const preset = this._rulePresets && this._rulePresets[e.target.value];
      if (preset && preset.values) this._fillRuleFields(preset.values);
    });

    document.getElementById('settings-add-server').onclick = async () => {
      const result = await window.api.instances.add();
      if (result.success) {
        showToast(`Server ${result.instance} added`, 'success');
        await this.renderServerCards();
        updateNavStatus();
      } else {
        showToast(`Failed: ${result.error}`, 'danger');
      }
    };

    document.getElementById('settings-servers').addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-remove-server]');
      if (!btn) return;
      const inst = parseInt(btn.dataset.removeServer, 10);
      if (this._instances.length <= 1) {
        showToast('At least one server must remain', 'danger');
        return;
      }
      const proceed = await showConfirm(
        `Remove Server ${inst} from the dashboard? Its entry (ports, passwords) is deleted from config.json. Demos and logs on disk are kept.`,
        { title: 'Remove server', confirmLabel: 'Remove', danger: true }
      );
      if (!proceed) return;
      const result = await window.api.instances.remove(inst);
      if (result.success) {
        showToast(`Server ${inst} removed`, 'info');
        await this.renderServerCards();
        updateNavStatus();
      } else {
        showToast(`Failed: ${result.error}`, 'danger');
      }
    });

    // Admins & Roles
    await this.loadAdmins();
    document.getElementById('add-admin').onclick = () => {
      this._admins.push({ steamId: '', comment: '', flags: 'bcdghi', immunity: 50 });
      this.renderAdmins();
    };
    document.getElementById('save-admins').onclick = () => this.saveAdmins();

    const adminsList = document.getElementById('admins-list');
    adminsList.addEventListener('input', (e) => {
      const row = e.target.closest('[data-idx]');
      const field = e.target.dataset.field;
      if (!row || !field || field === 'role') return;
      const admin = this._admins[parseInt(row.dataset.idx, 10)];
      if (!admin) return;
      if (field === 'immunity') admin.immunity = parseInt(e.target.value, 10) || 0;
      else admin[field] = e.target.value;
    });
    adminsList.addEventListener('change', (e) => {
      if (e.target.dataset.field !== 'role') return;
      const row = e.target.closest('[data-idx]');
      const admin = row && this._admins[parseInt(row.dataset.idx, 10)];
      const role = this._ADMIN_ROLES.find(r => r.id === e.target.value);
      if (!admin || !role) return;
      if (role.id !== 'custom') {
        admin.flags = role.flags;
        admin.immunity = role.immunity;
      }
      this.renderAdmins(); // reflect new flags/immunity + toggle the flags input
    });
    adminsList.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-del]');
      if (!btn) return;
      this._admins.splice(parseInt(btn.dataset.del, 10), 1);
      this.renderAdmins();
    });

    document.getElementById('browse-serverDir').onclick = async () => {
      const folder = await window.api.dialog.selectFolder();
      if (folder) {
        document.getElementById('setting-serverDir').value = folder;
      }
    };

    document.getElementById('save-settings').onclick = async () => {
      let firstError = null;
      for (const f of this._fields()) {
        const el = document.getElementById(`setting-${f}`);
        if (!el) continue;
        let val = el.value;
        if (el.type === 'number') val = parseInt(val) || 0;
        if (this._BOOL_FIELDS.includes(f)) val = val === '1';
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
      for (const f of this._fields()) {
        const el = document.getElementById(`setting-${f}`);
        if (el && current[f] !== undefined) {
          el.value = this._BOOL_FIELDS.includes(f) ? (current[f] ? '1' : '0') : current[f];
        }
      }
      showToast('Settings reloaded from config', 'info');
    };
  },

  // Pick up servers added/removed elsewhere (and wizard-added admins)
  // when navigating back.
  onShow() {
    this.renderServerCards();
    this.loadAdmins();
    this.loadRules();
    this.loadMapPool();
  }
});
