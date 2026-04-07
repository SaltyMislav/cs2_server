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

// Setup navigation
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const page = link.dataset.page;
      if (page) navigateTo(page);
    });
  });

  // Start on servers page
  navigateTo('servers');
});

// Helper: show toast notification
function showToast(message, type = 'info') {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = `toast alert alert-${type}`;
  toast.style.cssText = 'position:fixed;top:16px;right:16px;z-index:9999;min-width:250px;animation:fadeIn .2s';
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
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
