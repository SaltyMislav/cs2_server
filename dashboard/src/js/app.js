// =============================================================================
// SPA Router - Page Navigation
// =============================================================================

const pages = {};
let currentPage = null;

// Register page handlers
function registerPage(name, handler) {
  pages[name] = handler;
}

// Cache for page DOM elements so they persist across navigation
const pageCache = {};

// Navigate to a page
async function navigateTo(pageName) {
  const container = document.getElementById('page-container');

  // Update nav
  document.querySelectorAll('.nav-link').forEach(link => {
    link.classList.toggle('active', link.dataset.page === pageName);
  });

  // Hide current page (don't destroy it)
  if (currentPage && pageCache[currentPage]) {
    pageCache[currentPage].style.display = 'none';
    if (pages[currentPage] && pages[currentPage].onHide) {
      pages[currentPage].onHide();
    }
  }

  currentPage = pageName;

  // Show cached page or create new one
  if (pageCache[pageName]) {
    pageCache[pageName].style.display = '';
    if (pages[pageName] && pages[pageName].onShow) {
      pages[pageName].onShow();
    }
  } else if (pages[pageName]) {
    const wrapper = document.createElement('div');
    wrapper.dataset.pageName = pageName;
    wrapper.innerHTML = pages[pageName].render();
    container.appendChild(wrapper);
    pageCache[pageName] = wrapper;
    if (pages[pageName].init) {
      await pages[pageName].init();
    }
  } else {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = `<div class="empty-state"><p>Page "${pageName}" not found</p></div>`;
    container.appendChild(wrapper);
    pageCache[pageName] = wrapper;
  }
}

// Red dot on the Setup nav entry while any health check is failing
function refreshHealthBadge(checks) {
  const link = document.querySelector('.nav-link[data-page="setup"]');
  if (!link) return;
  link.classList.toggle('has-issues', checks.some(c => c.status === 'fail'));
}

async function checkHealthOnStartup() {
  try {
    const res = await window.api.health.run();
    if (res.success) refreshHealthBadge(res.checks);
  } catch { /* setup page can still run checks manually */ }
}

// Sidebar server status dots, visible from every page
async function updateNavStatus() {
  try {
    const statuses = await window.api.server.statusAll();
    for (const inst of [1, 2]) {
      const dot = document.getElementById(`nav-dot-${inst}`);
      if (dot) dot.classList.toggle('running', !!(statuses[inst] && statuses[inst].running));
    }
  } catch { /* main process busy; try again next tick */ }
}

// Setup navigation
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const page = link.dataset.page;
      if (page) navigateTo(page);
    });
  });

  const navStatus = document.getElementById('nav-status');
  if (navStatus) {
    navStatus.addEventListener('click', () => navigateTo('servers'));
  }
  updateNavStatus();
  setInterval(updateNavStatus, 10000);
  checkHealthOnStartup();

  // Auto-update (NSIS installs): the main process downloads new versions in
  // the background and reports here; offer a one-click restart when ready.
  window.api.update.onEvent((state) => {
    if (state.status === 'downloaded') showUpdateReadyToast(state.version);
  });
  window.api.update.state().then((state) => {
    if (state.status === 'downloaded') showUpdateReadyToast(state.version);
  }).catch(() => {});

  // First run (no server dir or RCON password yet): open the setup wizard.
  // Otherwise start on the servers page.
  (async () => {
    try {
      const s = await window.api.config.getAll();
      if (!s.serverDir || !s.server1Rcon) {
        navigateTo('wizard');
        return;
      }
    } catch { /* fall through to normal start */ }
    navigateTo('servers');
  })();
});

// Helper: show toast notification. Toasts stack; errors persist until
// clicked so a failure can't scroll away unseen.
function showToast(message, type = 'info') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  toast.onclick = () => toast.remove();
  container.appendChild(toast);

  if (type !== 'danger') {
    setTimeout(() => {
      toast.classList.add('toast-out');
      setTimeout(() => toast.remove(), 220);
    }, 3500);
  }

  while (container.children.length > 5) {
    container.removeChild(container.firstChild);
  }
}

// Helper: styled confirm dialog replacing native confirm().
// Usage: if (!(await showConfirm('Delete this?', { danger: true }))) return;
function showConfirm(message, opts = {}) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <h3 class="modal-title"></h3>
        <div class="modal-body"></div>
        <div class="modal-actions">
          <button class="btn btn-secondary" data-act="cancel">Cancel</button>
          <button class="btn ${opts.danger ? 'btn-danger' : 'btn-primary'}" data-act="ok"></button>
        </div>
      </div>`;
    overlay.querySelector('.modal-title').textContent = opts.title || 'Confirm';
    overlay.querySelector('.modal-body').textContent = message;
    overlay.querySelector('[data-act="ok"]').textContent = opts.confirmLabel || 'Confirm';

    const done = (val) => {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      resolve(val);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') done(false);
      if (e.key === 'Enter') done(true);
    };
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) { done(false); return; }
      const btn = e.target.closest('button[data-act]');
      if (btn) done(btn.dataset.act === 'ok');
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
    overlay.querySelector('[data-act="ok"]').focus();
  });
}

// Persistent toast with a restart button, shown once an update is downloaded.
function showUpdateReadyToast(version) {
  if (document.getElementById('update-ready-toast')) return;
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.id = 'update-ready-toast';
  toast.className = 'toast toast-success';
  const msg = document.createElement('span');
  msg.textContent = `Dashboard ${version} downloaded. `;
  const btn = document.createElement('button');
  btn.className = 'btn btn-primary btn-sm';
  btn.style.marginLeft = '8px';
  btn.textContent = 'Restart to update';
  btn.onclick = (e) => {
    e.stopPropagation();
    window.api.update.install();
  };
  toast.appendChild(msg);
  toast.appendChild(btn);
  toast.onclick = () => toast.remove(); // dismiss; installs on next quit anyway
  container.appendChild(toast);
}

// Helper: escape a string for interpolation into HTML markup or attribute
// values. Anything user-controlled (filenames, team/player names, hostnames,
// server responses) must pass through this before landing in innerHTML.
function escapeHtml(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

// Helper: format date
function formatDate(isoString) {
  const d = new Date(isoString);
  return d.toLocaleDateString() + ' ' + d.toLocaleTimeString();
}

// Helper: format file size
function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}
