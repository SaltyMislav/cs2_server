const https = require('https');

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

  // -> { version: '0.8.15' }
  static async latestMatchZy() {
    const rel = await this.fetchJson('https://api.github.com/repos/shobhit-pathak/MatchZy/releases/latest');
    const version = String(rel.tag_name || '').replace(/^v/, '');
    if (!/^\d+\.\d+/.test(version)) throw new Error(`Unexpected MatchZy tag: "${rel.tag_name}"`);
    return { version };
  }

  /**
   * @param pinned { metamodVersion, metamodBuild, cssVersion, matchzyVersion }
   * @returns [{ id, name, pinned, latest, updateAvailable, error? }]
   */
  static async checkAll(pinned) {
    const results = [];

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
