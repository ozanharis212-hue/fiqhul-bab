// ============================================================
// SHARED UTILITIES — FIQHUL BAB V2
// ============================================================

const TOKEN_KEY = 'fiqhul_bab_token';

function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function apiFetch(url, options = {}) {
  const token = getToken();
  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  let data = {};
  try {
    data = await res.json();
  } catch (_) {
    data = { ok: false, error: 'Respons server tidak valid.' };
  }

  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `Permintaan gagal (${res.status})`);
  }
  return data;
}

function showView(name) {
  ['login', 'student', 'teacher'].forEach(v => {
    const el = document.getElementById(`view-${v}`);
    if (!el) return;
    if (v === name) {
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  });
}

function showLoader(text = 'Memuat data...') {
  const el = document.getElementById('global-loader');
  const t = document.getElementById('global-loader-text');
  if (t) t.textContent = text;
  if (el) {
    el.classList.remove('hidden');
    el.classList.add('flex');
  }
}

function hideLoader() {
  const el = document.getElementById('global-loader');
  if (el) {
    el.classList.add('hidden');
    el.classList.remove('flex');
  }
}

function toast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const colors = {
    success: 'bg-emerald-900 text-amber-50 border-emerald-700',
    error: 'bg-red-700 text-white border-red-800',
    info: 'bg-slate-900 text-white border-slate-700',
    warning: 'bg-amber-600 text-white border-amber-700'
  };

  const el = document.createElement('div');
  el.className = `pointer-events-auto rounded-xl border px-4 py-3 text-xs font-medium shadow-lg fade-in ${colors[type] || colors.info}`;
  el.textContent = message;
  container.appendChild(el);

  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s';
    setTimeout(() => el.remove(), 260);
  }, 3500);
}

function openModal(html, maxWidth = 'max-w-lg') {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `<div class="w-full ${maxWidth} bezel-card rounded-2xl max-h-[92vh] overflow-y-auto fade-in">${html}</div>`;
  root.classList.remove('hidden');
  root.classList.add('flex');
  if (window.lucide) lucide.createIcons();
}

function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.classList.add('hidden');
  root.classList.remove('flex');
  root.innerHTML = '';
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDate(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

async function logoutApp() {
  try {
    await apiFetch('/api/auth?action=logout', { method: 'POST' });
  } catch (_) {}
  clearToken();
  window.CURRENT_USER = null;
  showView('login');
}

function downloadTextFile(filename, content, mime = 'text/html;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
