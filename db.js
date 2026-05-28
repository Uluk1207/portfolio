/**
 * JSON-based persistent database
 * Reliable on all platforms (Windows/Mac/Linux)
 * No native modules needed
 */
const path = require('path');
const fs   = require('fs');

const DB_PATH = path.join(__dirname, 'data.json');

// In-memory store
let store = {
  users: [],
  profiles: [],
  education: [],
  skills: [],
  projects: [],
  achievements: [],
  experience: [],
  portfolio_status: [],
  _counters: {}
};

// ── Persistence ──────────────────────────────────────────────────────────────

function load() {
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      store = JSON.parse(raw);
      console.log('[DB] Loaded from data.json, users:', (store.users||[]).length);
    } else {
      // Try to migrate from old portfolio.db (sql.js format)
      const OLD_DB = path.join(__dirname, 'portfolio.db');
      if (fs.existsSync(OLD_DB)) {
        console.log('[DB] Found old portfolio.db, migrating...');
        migrateFromSqlite(OLD_DB);
      } else {
        console.log('[DB] Starting fresh');
      }
    }
  } catch(e) {
    console.error('[DB] Load error, starting fresh:', e.message);
  }
}

function migrateFromSqlite(dbPath) {
  try {
    const initSqlJs = require('sql.js');
    // sync-like using child_process
    const { execSync } = require('child_process');
    // Use node to run migration inline
    const data = fs.readFileSync(dbPath);
    
    // We'll do it async-compatible way: load sql.js synchronously via execFileSync
    // Actually sql.js is async, so we do a workaround: migrate in getDb()
    store._needsMigration = dbPath;
    console.log('[DB] Migration scheduled from:', dbPath);
  } catch(e) {
    console.log('[DB] Migration failed, starting fresh:', e.message);
  }
}

function save() {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch(e) {
    console.error('[DB] Save error:', e.message);
  }
}

function nextId(table) {
  store._counters[table] = (store._counters[table] || 0) + 1;
  return store._counters[table];
}

// ── Init ─────────────────────────────────────────────────────────────────────

function initAdmin() {
  const bcrypt = require('bcryptjs');
  const exists = store.users.find(u => u.email === 'admin@portfolio.ru');
  if (!exists) {
    const id = nextId('users');
    store.users.push({
      id, email: 'admin@portfolio.ru',
      password: bcrypt.hashSync('admin123', 10),
      role: 'admin', created_at: new Date().toISOString(), is_active: 1
    });
    save();
    console.log('[DB] Admin created');
  }
}

async function getDb() {
  load();

  // Migrate from old portfolio.db if needed
  if (store._needsMigration) {
    const dbPath = store._needsMigration;
    delete store._needsMigration;
    try {
      await migrateFromSqliteAsync(dbPath);
    } catch(e) {
      console.error('[DB] Migration error:', e.message);
    }
  }

  initAdmin();
  setupExitHandlers();
  return store;
}

async function migrateFromSqliteAsync(dbPath) {
  const initSqlJs = require('sql.js');
  const SQL = await initSqlJs();
  const data = fs.readFileSync(dbPath);
  const sqlDb = new SQL.Database(data);

  function sq(sql) {
    try {
      const stmt = sqlDb.prepare(sql);
      const rows = [];
      while (stmt.step()) rows.push(stmt.getAsObject());
      stmt.free();
      return rows;
    } catch(e) { return []; }
  }

  store.users            = sq('SELECT * FROM users');
  store.profiles         = sq('SELECT * FROM profiles');
  store.education        = sq('SELECT * FROM education');
  store.skills           = sq('SELECT * FROM skills');
  store.projects         = sq('SELECT * FROM projects');
  store.achievements     = sq('SELECT * FROM achievements');
  store.experience       = sq('SELECT * FROM experience');
  store.portfolio_status = sq('SELECT * FROM portfolio_status');

  // Rebuild ID counters
  ['users','profiles','education','skills','projects','achievements','experience','portfolio_status'].forEach(t => {
    const maxId = (store[t]||[]).reduce((m,r) => Math.max(m, Number(r.id)||0), 0);
    store._counters[t] = maxId;
  });

  console.log('[DB] Migrated from portfolio.db:', store.users.length, 'users,', store.projects.length, 'projects');
  save();
}

function setupExitHandlers() {
  process.removeAllListeners('SIGINT');
  process.removeAllListeners('SIGTERM');
  process.on('SIGINT',  () => { save(); process.exit(0); });
  process.on('SIGTERM', () => { save(); process.exit(0); });
  process.on('exit',    () => { save(); });
}

// ── Query helpers ─────────────────────────────────────────────────────────────

function getTable(name) {
  if (!store[name]) store[name] = [];
  return store[name];
}

// Simulate SQL-like interface used by routes
function query(sql, params = []) {
  sql = sql.trim().replace(/\s+/g, ' ');

  // SELECT last_insert_rowid()
  if (/SELECT last_insert_rowid/i.test(sql)) {
    return [{ id: store._lastId || 0 }];
  }

  // Parse table name
  const fromMatch = sql.match(/FROM\s+(\w+)/i);
  const table = fromMatch ? fromMatch[1] : null;

  if (!table) return [];
  const rows = getTable(table);

  // WHERE parser
  const where = parseWhere(sql, params);
  let result = rows.filter(where);

  // JOIN support (simple left join)
  const joinMatch = sql.match(/LEFT JOIN\s+(\w+)\s+\w+\s+ON\s+(\w+)\.(\w+)\s*=\s*(\w+)\.(\w+)/gi);
  if (joinMatch) {
    result = result.map(row => {
      let merged = { ...row };
      joinMatch.forEach(jstr => {
        const jm = jstr.match(/LEFT JOIN\s+(\w+)\s+(\w+)\s+ON\s+(\w+)\.(\w+)\s*=\s*(\w+)\.(\w+)/i);
        if (!jm) return;
        const [,jTable,,, leftAlias, leftCol, rightAlias, rightCol] = jm;
        // figure out which side is main table
        const jRows = getTable(jTable);
        const match = jRows.find(jr => jr[rightCol] === row[leftCol] || jr[leftCol] === row[rightCol]);
        if (match) merged = { ...merged, ...match };
      });
      return merged;
    });
  }

  // SELECT columns
  const selMatch = sql.match(/SELECT\s+(.*?)\s+FROM/i);
  if (selMatch && selMatch[1].trim() !== '*') {
    const cols = selMatch[1].split(',').map(c => {
      const parts = c.trim().split(/\s+as\s+/i);
      const col = parts[0].trim().split('.').pop();
      const alias = parts[1] ? parts[1].trim() : col;
      return { col, alias };
    });
    result = result.map(row => {
      const out = {};
      cols.forEach(({ col, alias }) => {
        if (col === '*') Object.assign(out, row);
        else out[alias] = row[col] !== undefined ? row[col] : null;
      });
      return out;
    });
  }

  // COUNT(*)
  if (/SELECT COUNT\(\*\)/i.test(sql)) {
    return [{ c: result.length }];
  }

  // ORDER BY
  const orderMatch = sql.match(/ORDER BY\s+(\w+)(?:\s+(ASC|DESC))?/i);
  if (orderMatch) {
    const col = orderMatch[1], dir = (orderMatch[2]||'ASC').toUpperCase();
    result.sort((a,b) => dir==='ASC'
      ? String(a[col]||'').localeCompare(String(b[col]||''))
      : String(b[col]||'').localeCompare(String(a[col]||'')));
  }

  return result;
}

function parseWhere(sql, params) {
  const whereMatch = sql.match(/WHERE\s+(.+?)(?:\s+ORDER|\s+GROUP|\s+LIMIT|$)/i);
  if (!whereMatch) return () => true;

  let conditions = whereMatch[1];
  let paramIdx = 0;
  const tests = [];

  // Split by AND
  const parts = conditions.split(/\s+AND\s+/i);
  parts.forEach(part => {
    part = part.trim();
    if (part.includes('=')) {
      const [rawCol, rawVal] = part.split('=').map(s => s.trim());
      const col = rawCol.split('.').pop().replace(/['"]/g, '');
      let val;
      if (rawVal === '?') {
        val = params[paramIdx++];
      } else {
        val = rawVal.replace(/['"]/g, '');
        if (val === 'student' || val === 'admin' || val === 'draft' || val === 'pending' || val === 'verified' || val === 'rejected') {
          // string literal
        } else if (!isNaN(val)) {
          val = Number(val);
        }
      }
      tests.push(row => {
        const rv = row[col];
        if (typeof val === 'number') return Number(rv) === val;
        return String(rv||'') === String(val||'');
      });
    }
  });

  return row => tests.every(t => t(row));
}

function run(sql, params = []) {
  sql = sql.trim().replace(/\s+/g, ' ');
  const upperSql = sql.toUpperCase();
  let lastId = 0;

  if (upperSql.startsWith('INSERT')) {
    lastId = handleInsert(sql, params);
  } else if (upperSql.startsWith('UPDATE')) {
    handleUpdate(sql, params);
  } else if (upperSql.startsWith('DELETE')) {
    handleDelete(sql, params);
  }

  store._lastId = lastId;
  save();
  return { lastInsertRowid: lastId };
}

function handleInsert(sql, params) {
  const orIgnore = /INSERT OR IGNORE/i.test(sql);
  const tableMatch = sql.match(/INTO\s+(\w+)\s*\(([^)]+)\)/i);
  if (!tableMatch) return 0;

  const table = tableMatch[1];
  const cols = tableMatch[2].split(',').map(c => c.trim());
  const rows = getTable(table);

  // Check UNIQUE for OR IGNORE
  if (orIgnore) {
    const emailIdx = cols.indexOf('email');
    // Only email is truly unique (users table)
    if (emailIdx >= 0) {
      const emailVal = params[emailIdx];
      if (rows.find(r => r.email === emailVal)) return 0;
    }
    // user_id unique only for profiles and portfolio_status (1 row per user)
    const uniqueUserTables = ['profiles', 'portfolio_status'];
    if (uniqueUserTables.includes(table)) {
      const userIdIdx = cols.indexOf('user_id');
      if (userIdIdx >= 0) {
        const uidVal = params[userIdIdx];
        if (rows.find(r => String(r.user_id) === String(uidVal))) return 0;
      }
    }
  }

  const id = nextId(table);
  const row = { id };
  cols.forEach((col, i) => { row[col] = params[i] !== undefined ? params[i] : null; });
  if (!row.created_at && (table === 'users' || table === 'projects')) {
    row.created_at = new Date().toISOString();
  }
  rows.push(row);
  return id;
}

function handleUpdate(sql, params) {
  // UPDATE table SET col1=?, col2=? WHERE col=?
  const tableMatch = sql.match(/UPDATE\s+(\w+)\s+SET\s+(.+?)\s+WHERE\s+(.+)/i);
  if (!tableMatch) return;

  const table = tableMatch[1];
  const setPart = tableMatch[2];
  const wherePart = tableMatch[3];
  const rows = getTable(table);

  const setCols = setPart.split(',').map(s => s.trim().split('=')[0].trim());
  const whereCol = wherePart.match(/(\w+)\s*=\s*\?/);
  const whereColName = whereCol ? whereCol[1] : null;

  let paramIdx = 0;
  const updates = {};
  setCols.forEach(col => { updates[col] = params[paramIdx++]; });
  const whereVal = params[paramIdx];

  rows.forEach(row => {
    if (!whereColName || String(row[whereColName]) === String(whereVal)) {
      Object.assign(row, updates);
    }
  });
}

function handleDelete(sql, params) {
  const tableMatch = sql.match(/DELETE FROM\s+(\w+)\s+WHERE\s+(\w+)\s*=\s*\?/i);
  if (!tableMatch) return;

  const table = tableMatch[1];
  const col = tableMatch[2];
  const val = params[0];
  store[table] = getTable(table).filter(r => String(r[col]) !== String(val));
}

function saveDb() { save(); }

module.exports = { getDb, query, run, saveDb };
