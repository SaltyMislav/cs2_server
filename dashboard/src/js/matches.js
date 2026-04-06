// =============================================================================
// Matches Page - Create, edit, load match configs
// =============================================================================

registerPage('matches', {
  _configs: [],

  render() {
    return `
      <div class="page-header">
        <h2>Match Management</h2>
        <p>Create and manage get5 match configurations</p>
      </div>

      <div class="tabs">
        <button class="tab active" id="tab-list">Match Configs</button>
        <button class="tab" id="tab-create">Create New</button>
      </div>

      <div id="match-list-view">
        <div id="match-list-content">Loading...</div>
      </div>

      <div id="match-create-view" class="hidden">
        <div class="card">
          <div class="card-header">
            <h3>New Match Configuration</h3>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label>Match ID</label>
              <input type="text" class="form-input" id="match-id" placeholder="bo3_playoffs_001">
            </div>
            <div class="form-group">
              <label>Format</label>
              <select class="form-select" id="match-format">
                <option value="1">Best of 1</option>
                <option value="3" selected>Best of 3</option>
                <option value="5">Best of 5</option>
              </select>
            </div>
          </div>

          <div class="form-group">
            <label>Side Selection</label>
            <select class="form-select" id="match-side-type" style="width:200px">
              <option value="knife" selected>Knife Round</option>
              <option value="standard">Standard (Team1=CT)</option>
              <option value="never_knife">No Knife</option>
            </select>
          </div>

          <!-- Map Pool -->
          <div class="form-group mt-16">
            <label>Map Pool</label>
            <div class="map-pool-grid" id="map-pool">
              <label class="map-checkbox"><input type="checkbox" value="de_ancient" checked><span>de_ancient</span></label>
              <label class="map-checkbox"><input type="checkbox" value="de_anubis" checked><span>de_anubis</span></label>
              <label class="map-checkbox"><input type="checkbox" value="de_dust2" checked><span>de_dust2</span></label>
              <label class="map-checkbox"><input type="checkbox" value="de_inferno" checked><span>de_inferno</span></label>
              <label class="map-checkbox"><input type="checkbox" value="de_mirage" checked><span>de_mirage</span></label>
              <label class="map-checkbox"><input type="checkbox" value="de_nuke" checked><span>de_nuke</span></label>
              <label class="map-checkbox"><input type="checkbox" value="de_overpass" checked><span>de_overpass</span></label>
            </div>
          </div>

          <!-- Team 1 -->
          <div class="card mt-16" style="background:var(--bg-tertiary)">
            <h3 class="mb-8">Team 1</h3>
            <div class="form-row-3">
              <div class="form-group"><label>Team Name</label><input type="text" class="form-input" id="team1-name" placeholder="Team Alpha"></div>
              <div class="form-group"><label>Tag</label><input type="text" class="form-input" id="team1-tag" placeholder="ALPHA"></div>
              <div class="form-group"><label>Country</label><input type="text" class="form-input" id="team1-flag" placeholder="US" maxlength="2"></div>
            </div>
            <label class="mb-8" style="font-size:12px;color:var(--text-secondary)">Players (SteamID64 | Name)</label>
            <div id="team1-players">
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000001"><input type="text" class="form-input" placeholder="Player1"></div>
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000002"><input type="text" class="form-input" placeholder="Player2"></div>
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000003"><input type="text" class="form-input" placeholder="Player3"></div>
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000004"><input type="text" class="form-input" placeholder="Player4"></div>
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000005"><input type="text" class="form-input" placeholder="Player5"></div>
            </div>
            <label class="mt-8 mb-8" style="font-size:12px;color:var(--text-secondary)">Coach (optional)</label>
            <div class="player-row"><input type="text" class="form-input" id="team1-coach-id" placeholder="76561198000000006"><input type="text" class="form-input" id="team1-coach-name" placeholder="Coach"></div>
          </div>

          <!-- Team 2 -->
          <div class="card mt-16" style="background:var(--bg-tertiary)">
            <h3 class="mb-8">Team 2</h3>
            <div class="form-row-3">
              <div class="form-group"><label>Team Name</label><input type="text" class="form-input" id="team2-name" placeholder="Team Bravo"></div>
              <div class="form-group"><label>Tag</label><input type="text" class="form-input" id="team2-tag" placeholder="BRAVO"></div>
              <div class="form-group"><label>Country</label><input type="text" class="form-input" id="team2-flag" placeholder="EU" maxlength="2"></div>
            </div>
            <label class="mb-8" style="font-size:12px;color:var(--text-secondary)">Players (SteamID64 | Name)</label>
            <div id="team2-players">
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000011"><input type="text" class="form-input" placeholder="Player1"></div>
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000012"><input type="text" class="form-input" placeholder="Player2"></div>
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000013"><input type="text" class="form-input" placeholder="Player3"></div>
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000014"><input type="text" class="form-input" placeholder="Player4"></div>
              <div class="player-row"><input type="text" class="form-input" placeholder="76561198000000015"><input type="text" class="form-input" placeholder="Player5"></div>
            </div>
            <label class="mt-8 mb-8" style="font-size:12px;color:var(--text-secondary)">Coach (optional)</label>
            <div class="player-row"><input type="text" class="form-input" id="team2-coach-id" placeholder="76561198000000016"><input type="text" class="form-input" id="team2-coach-name" placeholder="Coach"></div>
          </div>

          <div class="btn-group mt-16">
            <button class="btn btn-primary" id="save-match">Save Config</button>
            <button class="btn btn-secondary" id="save-and-load-1">Save & Load on Server 1</button>
            <button class="btn btn-secondary" id="save-and-load-2">Save & Load on Server 2</button>
          </div>
        </div>
      </div>
    `;
  },

  async init() {
    document.getElementById('tab-list').onclick = () => {
      document.getElementById('tab-list').classList.add('active');
      document.getElementById('tab-create').classList.remove('active');
      document.getElementById('match-list-view').classList.remove('hidden');
      document.getElementById('match-create-view').classList.add('hidden');
    };

    document.getElementById('tab-create').onclick = () => {
      document.getElementById('tab-create').classList.add('active');
      document.getElementById('tab-list').classList.remove('active');
      document.getElementById('match-create-view').classList.remove('hidden');
      document.getElementById('match-list-view').classList.add('hidden');
    };

    document.getElementById('save-match').onclick = () => this.saveMatch();
    document.getElementById('save-and-load-1').onclick = () => this.saveMatch(1);
    document.getElementById('save-and-load-2').onclick = () => this.saveMatch(2);

    await this.refreshList();
  },

  async refreshList() {
    const configs = await window.api.match.list();
    this._configs = configs;
    const container = document.getElementById('match-list-content');

    if (configs.length === 0) {
      container.innerHTML = '<div class="empty-state"><p>No match configs found</p></div>';
      return;
    }

    container.innerHTML = `
      <table class="table">
        <thead>
          <tr>
            <th>File</th>
            <th>Match ID</th>
            <th>Format</th>
            <th>Teams</th>
            <th>Modified</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${configs.map(c => `
            <tr>
              <td style="font-family:var(--font-mono);font-size:12px">${c.filename}</td>
              <td>${c.matchid || '--'}</td>
              <td>Bo${c.num_maps || '?'}</td>
              <td>${c.team1 || '?'} vs ${c.team2 || '?'}</td>
              <td class="text-muted" style="font-size:12px">${formatDate(c.modified)}</td>
              <td>
                <div class="btn-group">
                  <button class="btn btn-primary btn-sm" onclick="pages.matches.loadOnServer(1, '${c.filename}')">Load S1</button>
                  <button class="btn btn-primary btn-sm" onclick="pages.matches.loadOnServer(2, '${c.filename}')">Load S2</button>
                  <button class="btn btn-danger btn-sm" onclick="pages.matches.deleteConfig('${c.filename}')">Del</button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  },

  async loadOnServer(instance, filename) {
    const result = await window.api.match.loadOnServer(instance, filename);
    if (result.success) {
      showToast(`Match loaded on Server ${instance}`, 'success');
    } else {
      showToast(`Failed: ${result.error}`, 'danger');
    }
  },

  async deleteConfig(filename) {
    if (filename.startsWith('example_') || filename.startsWith('match_bo')) {
      showToast('Cannot delete template configs', 'danger');
      return;
    }
    const result = await window.api.match.delete(filename);
    if (result.success) {
      showToast('Config deleted', 'info');
      await this.refreshList();
    } else {
      showToast(`Failed: ${result.error}`, 'danger');
    }
  },

  buildTeam(prefix) {
    const name = document.getElementById(`${prefix}-name`).value || `Team ${prefix === 'team1' ? 'Alpha' : 'Bravo'}`;
    const tag = document.getElementById(`${prefix}-tag`).value || name.substring(0, 5).toUpperCase();
    const flag = document.getElementById(`${prefix}-flag`).value || 'US';

    const playerRows = document.querySelectorAll(`#${prefix}-players .player-row`);
    const players = {};
    playerRows.forEach(row => {
      const inputs = row.querySelectorAll('input');
      const steamid = inputs[0].value.trim();
      const playerName = inputs[1].value.trim();
      if (steamid) {
        players[steamid] = playerName || 'Player';
      }
    });

    const team = { name, tag, flag, players };

    const coachId = document.getElementById(`${prefix}-coach-id`).value.trim();
    const coachName = document.getElementById(`${prefix}-coach-name`).value.trim();
    if (coachId) {
      team.coaches = { [coachId]: coachName || 'Coach' };
    }

    return team;
  },

  async saveMatch(loadOnInstance = null) {
    const matchId = document.getElementById('match-id').value.trim();
    if (!matchId) {
      showToast('Match ID is required', 'danger');
      return;
    }

    const numMaps = parseInt(document.getElementById('match-format').value);
    const sideType = document.getElementById('match-side-type').value;

    const mapChecks = document.querySelectorAll('#map-pool input[type=checkbox]:checked');
    const mapPool = Array.from(mapChecks).map(c => c.value);

    if (mapPool.length < numMaps) {
      showToast(`Need at least ${numMaps} maps in pool for Bo${numMaps}`, 'danger');
      return;
    }

    const mapSides = Array(numMaps).fill(sideType === 'knife' ? 'knife' : 'team1_ct');

    const matchConfig = {
      matchid: matchId,
      num_maps: numMaps,
      clinch_series: true,
      players_per_team: 5,
      coaches_per_team: 1,
      coaches_must_ready: true,
      min_players_to_ready: 5,
      min_spectators_to_ready: 0,
      skip_veto: false,
      veto_first: 'team1',
      side_type: sideType,
      map_sides: mapSides,
      maplist: [],
      map_pool: mapPool,
      team1: this.buildTeam('team1'),
      team2: this.buildTeam('team2'),
      cvars: {
        hostname: `Tournament Server - Bo${numMaps}`
      }
    };

    const filename = `${matchId}.json`;
    const result = await window.api.match.save(filename, matchConfig);

    if (result.success) {
      showToast(`Config saved: ${filename}`, 'success');
      await this.refreshList();

      if (loadOnInstance) {
        await this.loadOnServer(loadOnInstance, filename);
      }
    } else {
      showToast(`Save failed: ${result.error}`, 'danger');
    }
  }
});
