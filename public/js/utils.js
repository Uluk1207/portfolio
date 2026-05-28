const API = '/api';

function getToken() { return localStorage.getItem('token'); }
function getUser() { try { return JSON.parse(localStorage.getItem('user')); } catch { return null; } }
function setAuth(token, user) { localStorage.setItem('token', token); localStorage.setItem('user', JSON.stringify(user)); }
function clearAuth() { localStorage.removeItem('token'); localStorage.removeItem('user'); }

async function apiFetch(url, options = {}) {
  const token = getToken();
  const res = await fetch(API + url, {
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...options.headers },
    ...options
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Ошибка запроса');
  return data;
}

function toast(msg, type = 'success') {
  let container = document.getElementById('toast-container');
  if (!container) { container = document.createElement('div'); container.id = 'toast-container'; container.className = 'toast-container'; document.body.appendChild(container); }
  const t = document.createElement('div');
  t.className = `toast toast-${type}`;
  t.textContent = msg;
  container.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateX(100%)'; t.style.transition = '0.3s'; setTimeout(() => t.remove(), 300); }, 3000);
}

function showModal(id) { document.getElementById(id).style.display = 'flex'; }
function hideModal(id) { document.getElementById(id).style.display = 'none'; }

function initTheme() {
  const theme = localStorage.getItem('theme') || 'light';
  document.documentElement.setAttribute('data-theme', theme);
  const btn = document.getElementById('theme-btn');
  if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
}
function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('theme', next);
  const btn = document.getElementById('theme-btn');
  if (btn) btn.textContent = next === 'dark' ? '☀️' : '🌙';
}

function avatarInitials(name) {
  if (!name) return '??';
  return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase();
}

function avatarColor(name) {
  const colors = ['avatar-green', 'avatar-blue', 'avatar-purple'];
  if (!name) return colors[0];
  return colors[name.charCodeAt(0) % colors.length];
}

function statusBadge(status) {
  const map = {
    draft:    ['badge-gray',   'Черновик'],
    pending:  ['badge-yellow', 'На проверке'],
    verified: ['badge-green',  'Подтверждено'],
    rejected: ['badge-red',    'Отклонено'],
    employed: ['badge-blue',   '💼 Трудоустроен']
  };
  const [cls, label] = map[status] || ['badge-gray', status];
  return `<span class="badge ${cls}"><span class="status-dot ${status}"></span>${label}</span>`;
}

function requireAuth(role) {
  const user = getUser();
  if (!user || !getToken()) { window.location.href = '/login'; return false; }
  if (role && user.role !== role) { window.location.href = user.role === 'admin' ? '/admin' : '/dashboard'; return false; }
  return true;
}

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  const themeBtn = document.getElementById('theme-btn');
  if (themeBtn) themeBtn.addEventListener('click', toggleTheme);

  // Navbar user state
  const user = getUser();
  const loginBtn = document.getElementById('nav-login');
  const regBtn = document.getElementById('nav-register');
  const userNav = document.getElementById('nav-user');
  const logoutBtn = document.getElementById('nav-logout');

  if (user && getToken()) {
    if (loginBtn) loginBtn.style.display = 'none';
    if (regBtn) regBtn.style.display = 'none';
    if (userNav) { userNav.style.display = 'flex'; userNav.querySelector('.nav-user-name').textContent = user.full_name || user.email; }
  } else {
    if (userNav) userNav.style.display = 'none';
  }
  if (logoutBtn) logoutBtn.addEventListener('click', () => { clearAuth(); window.location.href = '/'; });
});
