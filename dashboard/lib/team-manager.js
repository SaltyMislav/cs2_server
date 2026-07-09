const fs = require('fs');
const path = require('path');

// Team library persisted at get5/teams.json. Not a get5 match config —
// MatchManager.listConfigs excludes it from the match list.
class TeamManager {
  static filePath(repoDir) {
    return path.join(repoDir, 'get5', 'teams.json');
  }

  static readTeams(repoDir) {
    try {
      const data = JSON.parse(fs.readFileSync(this.filePath(repoDir), 'utf8'));
      return data && data.teams && typeof data.teams === 'object' ? data.teams : {};
    } catch {
      return {};
    }
  }

  static writeTeams(repoDir, teams) {
    const get5Dir = path.join(repoDir, 'get5');
    if (!fs.existsSync(get5Dir)) {
      fs.mkdirSync(get5Dir, { recursive: true });
    }
    const payload = {
      _comment: 'Dashboard team library. Managed from the Matches > Teams tab.',
      teams
    };
    fs.writeFileSync(this.filePath(repoDir), JSON.stringify(payload, null, 2), 'utf8');
  }

  static slugify(name) {
    const slug = String(name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    return slug || 'team';
  }

  static listTeams(repoDir) {
    const teams = this.readTeams(repoDir);
    return Object.entries(teams)
      .map(([id, t]) => ({ id, ...t }))
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  }

  static saveTeam(repoDir, team) {
    try {
      const name = team && typeof team.name === 'string' ? team.name.trim() : '';
      if (!name) return { success: false, error: 'Team name is required' };

      const teams = this.readTeams(repoDir);
      const id = team.id || this.slugify(name);
      const entry = {
        name,
        tag: team.tag || '',
        flag: team.flag || '',
        players: team.players && typeof team.players === 'object' ? team.players : {},
        modified: new Date().toISOString()
      };
      if (team.coaches && Object.keys(team.coaches).length > 0) {
        entry.coaches = team.coaches;
      }
      teams[id] = entry;
      this.writeTeams(repoDir, teams);
      return { success: true, id };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  static deleteTeam(repoDir, id) {
    try {
      const teams = this.readTeams(repoDir);
      if (!teams[id]) return { success: false, error: 'Team not found' };
      delete teams[id];
      this.writeTeams(repoDir, teams);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }
}

module.exports = TeamManager;
