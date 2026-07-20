const https = require('https');
const fs = require('fs');
const path = require('path');

const UA = 'cs2-tournament-dashboard';
// Where dashboard releases live — used for the "new dashboard version"
// check and the manual-download link shown to portable-exe users.
const DASHBOARD_REPO = 'SaltyMislav/cs2_server';
// Metamod's GitHub releases/latest points at the old Source-1 (1.12) branch;
// the canonical CS2 (2.0) dev-build pointer lives on mmsdrop.
const MMSDROP_BASE = 'https://mms.alliedmods.net/mmsdrop/2.0/';
const MMSDROP_POINTER = MMSDROP_BASE + 'mmsource-latest-windows';

class VersionCheck {
  static fetch(url, redirects = 0) {
    return new Promise((resolve, reject) => {
      if (redirects > 5) return reject(new Error(`Too many redirects: ${url}`));
      const req = https.get(url, { headers: { 'User-Agent': UA, Accept: 'application/json, text/plain, */*' } }, (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode)) {
          res.resume();
          return resolve(this.fetch(res.headers.location, redirects + 1));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode} from ${url}`));
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (c) => { body += c; });
        res.on('end', () => resolve(body));
        res.on('error', reject);
      });
      req.on('error', reject);
      req.setTimeout(15000, () => req.destroy(new Error(`Timeout fetching ${url}`)));
    });
  }

  static async fetchJson(url) {
    return JSON.parse(await this.fetch(url));
  }

  // Numeric segment compare: 1.0.370 vs 1.0.342 -> 1; equal -> 0
  static compareVersions(a, b) {
    const pa = String(a).split('.').map(n => parseInt(n, 10) || 0);
    const pb = String(b).split('.').map(n => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d !== 0) return d > 0 ? 1 : -1;
    }
    return 0;
  }

  // -> { version: '2.0', build: '1403', downloadUrl }
  static async latestMetamod() {
    const filename = (await this.fetch(MMSDROP_POINTER)).trim();
    // e.g. mmsource-2.0.0-git1403-windows.zip
    const m = filename.match(/^mmsource-(\d+\.\d+)\.\d+-git(\d+)-windows\.zip$/);
    if (!m) throw new Error(`Unexpected mmsdrop pointer: "${filename}"`);
    return { version: m[1], build: m[2], downloadUrl: MMSDROP_BASE + filename };
  }

  // -> { version: '1.0.370' }
  static async latestCss() {
    const rel = await this.fetchJson('https://api.github.com/repos/roflmuffin/CounterStrikeSharp/releases/latest');
    const version = String(rel.tag_name || '').replace(/^v/, '');
    if (!/^\d+\.\d+\.\d+/.test(version)) throw new Error(`Unexpected CSS tag: "${rel.tag_name}"`);
    return { version };
  }

  static dashboardReleasesUrl() {
    return `https://github.com/${DASHBOARD_REPO}/releases`;
  }

  // Latest dashboard release -> { version: '1.1.0', url }
  static async latestDashboard() {
    const rel = await this.fetchJson(`https://api.github.com/repos/${DASHBOARD_REPO}/releases/latest`);
    const version = String(rel.tag_name || '').replace(/^v/, '');
    if (!/^\d+\.\d+\.\d+/.test(version)) throw new Error(`Unexpected dashboard tag: "${rel.tag_name}"`);
    return { version, url: rel.html_url || this.dashboardReleasesUrl() };
  }

  // Installed CS2 server build info, read from disk (no network):
  // steam.inf carries the version Steam's UpToDateCheck understands,
  // appmanifest_730.acf the SteamCMD buildid shown in install logs.
  // -> { serverVersion, patchVersion, buildid } (fields null when unreadable)
  static readCs2Installed(serverDir) {
    const out = { serverVersion: null, patchVersion: null, buildid: null };
    if (!serverDir) return out;
    try {
      const inf = fs.readFileSync(path.join(serverDir, 'game', 'csgo', 'steam.inf'), 'utf8');
      const sv = inf.match(/^ServerVersion=(\d+)/m);
      const pv = inf.match(/^PatchVersion=([\d.]+)/m);
      if (sv) out.serverVersion = sv[1];
      if (pv) out.patchVersion = pv[1];
    } catch { /* not installed / unreadable */ }
    try {
      const acf = fs.readFileSync(path.join(serverDir, 'steamapps', 'appmanifest_730.acf'), 'utf8');
      const m = acf.match(/"buildid"\s+"(\d+)"/);
      if (m) out.buildid = m[1];
    } catch { /* manifest lives next to steamapps only for steamcmd installs */ }
    return out;
  }

  // Ask Steam whether the installed CS2 build is current. This is the same
  // check the game server itself performs ("Your server is out of date").
  // -> { installed: {..}, upToDate, requiredVersion, message }
  static async checkCs2(serverDir) {
    const installed = this.readCs2Installed(serverDir);
    if (!installed.serverVersion) {
      throw new Error('steam.inf not found — is the CS2 server installed?');
    }
    const data = await this.fetchJson(
      `https://api.steampowered.com/ISteamApps/UpToDateCheck/v1/?appid=730&version=${installed.serverVersion}`
    );
    const r = data && data.response;
    if (!r || r.success !== true) {
      throw new Error((r && r.error) || 'Steam UpToDateCheck returned no result');
    }
    return {
      installed,
      upToDate: !!r.up_to_date,
      requiredVersion: r.required_version != null ? String(r.required_version) : null,
      message: r.message || null
    };
  }

  // -> { version: '0.8.15' }
  static async latestMatchZy() {
    const rel = await this.fetchJson('https://api.github.com/repos/shobhit-pathak/MatchZy/releases/latest');
    const version = String(rel.tag_name || '').replace(/^v/, '');
    if (!/^\d+\.\d+/.test(version)) throw new Error(`Unexpected MatchZy tag: "${rel.tag_name}"`);
    return { version };
  }

  /**
   * @param pinned { metamodVersion, metamodBuild, cssVersion, matchzyVersion }
   * @param [serverDir] when set, the CS2 server build itself is checked too
   * @returns [{ id, name, pinned, latest, updateAvailable, error? }]
   */
  static async checkAll(pinned, serverDir) {
    const results = [];

    if (serverDir) {
      const installedLabel = () => {
        const i = this.readCs2Installed(serverDir);
        return i.patchVersion ? `${i.patchVersion}${i.buildid ? ` (build ${i.buildid})` : ''}` : 'not installed';
      };
      try {
        const cs2 = await this.checkCs2(serverDir);
        results.push({
          id: 'cs2',
          name: 'CS2 Dedicated Server',
          pinned: `${cs2.installed.patchVersion || cs2.installed.serverVersion}${cs2.installed.buildid ? ` (build ${cs2.installed.buildid})` : ''}`,
          latest: cs2.upToDate ? null : (cs2.requiredVersion || 'newer build'),
          updateAvailable: !cs2.upToDate,
          // CS2 has no pin to rewrite — the fix is running the installer's
          // cs2 task (which also re-patches gameinfo.gi). The UI keys off id.
          message: cs2.message
        });
      } catch (err) {
        results.push({ id: 'cs2', name: 'CS2 Dedicated Server', pinned: installedLabel(), error: err.message });
      }
    }

    try {
      const mm = await this.latestMetamod();
      results.push({
        id: 'metamod',
        name: 'Metamod:Source',
        pinned: `${pinned.metamodVersion} build ${pinned.metamodBuild}`,
        latest: `${mm.version} build ${mm.build}`,
        latestValues: { metamodVersion: mm.version, metamodBuild: mm.build },
        updateAvailable: String(mm.build) !== String(pinned.metamodBuild) || mm.version !== pinned.metamodVersion
      });
    } catch (err) {
      results.push({ id: 'metamod', name: 'Metamod:Source', pinned: `${pinned.metamodVersion} build ${pinned.metamodBuild}`, error: err.message });
    }

    try {
      const css = await this.latestCss();
      results.push({
        id: 'css',
        name: 'CounterStrikeSharp',
        pinned: pinned.cssVersion,
        latest: css.version,
        latestValues: { counterStrikeSharpVersion: css.version },
        updateAvailable: this.compareVersions(css.version, pinned.cssVersion) > 0
      });
    } catch (err) {
      results.push({ id: 'css', name: 'CounterStrikeSharp', pinned: pinned.cssVersion, error: err.message });
    }

    try {
      const mz = await this.latestMatchZy();
      results.push({
        id: 'matchzy',
        name: 'MatchZy',
        pinned: pinned.matchzyVersion,
        latest: mz.version,
        latestValues: { matchzyVersion: mz.version },
        updateAvailable: this.compareVersions(mz.version, pinned.matchzyVersion) > 0
      });
    } catch (err) {
      results.push({ id: 'matchzy', name: 'MatchZy', pinned: pinned.matchzyVersion, error: err.message });
    }

    return results;
  }
}

module.exports = VersionCheck;
