const express = require('express');
const bcrypt = require('bcryptjs');
const { query, run } = require('../db');
const { adminMiddleware } = require('../middleware/auth');
const router = express.Router();

// Stats (admin — full)
router.get('/stats', adminMiddleware, (req, res) => {
  const stats = getStats();
  res.json(stats);
});

// Stats (public — no auth needed)
router.get('/public-stats', (req, res) => {
  const stats = getStats();
  res.json(stats);
});

function getStats() {
  const users    = query('SELECT id, role FROM users');
  const students = users.filter(u => u.role === 'student');
  const statuses = query('SELECT status FROM portfolio_status');
  const projects = query('SELECT id FROM projects');
  const employed = query("SELECT user_id FROM portfolio_status WHERE status='employed'");
  return {
    total_students: students.length,
    pending:        statuses.filter(s => s.status === 'pending').length,
    verified:       statuses.filter(s => s.status === 'verified').length,
    employed:       employed.length,
    total_projects: projects.length
  };
}

// All users
router.get('/users', adminMiddleware, (req, res) => {
  const users = query('SELECT id, email, role, created_at, is_active FROM users');
  const profiles = query('SELECT user_id, full_name FROM profiles');
  const statuses = query('SELECT user_id, status FROM portfolio_status');

  const result = users.map(u => {
    const p = profiles.find(p => String(p.user_id) === String(u.id)) || {};
    const s = statuses.find(s => String(s.user_id) === String(u.id)) || {};
    return { ...u, full_name: p.full_name || '', portfolio_status: s.status || 'draft' };
  });
  res.json(result);
});

// Create user
router.post('/users', adminMiddleware, (req, res) => {
  const { email, password, full_name, role } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Заполните обязательные поля' });
  const exists = query('SELECT id FROM users WHERE email=?', [email]);
  if (exists.length) return res.status(400).json({ error: 'Email занят' });
  const hash = bcrypt.hashSync(password, 10);
  const r = run('INSERT OR IGNORE INTO users (email, password, role, is_active) VALUES (?,?,?,?)', [email, hash, role || 'student', 1]);
  const uid = r.lastInsertRowid;
  run('INSERT OR IGNORE INTO profiles (user_id, full_name) VALUES (?,?)', [uid, full_name || '']);
  run('INSERT OR IGNORE INTO portfolio_status (user_id, status) VALUES (?,?)', [uid, 'draft']);
  res.json({ id: uid });
});

// Update user
router.put('/users/:id', adminMiddleware, (req, res) => {
  const { email, full_name, role, is_active } = req.body;
  const id = req.params.id;
  const users = query('SELECT id FROM users WHERE id=?', [id]);
  if (!users.length) return res.status(404).json({ error: 'Не найден' });
  if (email !== undefined)     run('UPDATE users SET email=? WHERE id=?', [email, id]);
  if (role !== undefined)      run('UPDATE users SET role=? WHERE id=?', [role, id]);
  if (is_active !== undefined) run('UPDATE users SET is_active=? WHERE id=?', [is_active ? 1 : 0, id]);
  if (full_name !== undefined) run('UPDATE profiles SET full_name=? WHERE user_id=?', [full_name, id]);
  res.json({ message: 'ok' });
});

// Delete user
router.delete('/users/:id', adminMiddleware, (req, res) => {
  const id = req.params.id;
  ['experience','achievements','projects','skills','education','portfolio_status','profiles']
    .forEach(t => run(`DELETE FROM ${t} WHERE user_id=?`, [id]));
  run('DELETE FROM users WHERE id=?', [id]);
  res.json({ message: 'ok' });
});

// All portfolios
router.get('/portfolios', adminMiddleware, (req, res) => {
  const users    = query('SELECT id, email FROM users WHERE role=?', ['student']);
  const profiles = query('SELECT user_id, full_name, city FROM profiles');
  const statuses = query('SELECT user_id, status, verified_at, admin_note FROM portfolio_status');
  const projects = query('SELECT user_id FROM projects');
  const skills   = query('SELECT user_id FROM skills');

  const result = users.map(u => {
    const p  = profiles.find(p => String(p.user_id) === String(u.id)) || {};
    const s  = statuses.find(s => String(s.user_id) === String(u.id)) || {};
    const pc = projects.filter(p => String(p.user_id) === String(u.id)).length;
    const sc = skills.filter(s => String(s.user_id) === String(u.id)).length;
    return {
      id: u.id, email: u.email,
      full_name: p.full_name || '', city: p.city || '',
      status: s.status || 'draft',
      verified_at: s.verified_at || null,
      admin_note: s.admin_note || '',
      project_count: pc, skill_count: sc
    };
  });
  res.json(result);
});

// Verify / reject / submit / employed portfolio
router.post('/portfolios/:id/verify', adminMiddleware, (req, res) => {
  const { action, note } = req.body;
  let status;
  if (action === 'approve')       status = 'verified';
  else if (action === 'employed') status = 'employed';
  else if (action === 'pending_admin') status = 'pending';
  else status = 'rejected';
  const existing = query('SELECT user_id FROM portfolio_status WHERE user_id=?', [req.params.id]);
  if (existing.length) {
    run('UPDATE portfolio_status SET status=? WHERE user_id=?', [status, req.params.id]);
  } else {
    run('INSERT OR IGNORE INTO portfolio_status (user_id, status) VALUES (?,?)', [req.params.id, status]);
  }
  res.json({ message: 'ok' });
});

// Public: verified portfolios for homepage (no auth)
router.get('/public-portfolios', (req, res) => {
  const users    = require('../db').query('SELECT id, email FROM users WHERE role=?', ['student']);
  const profiles = require('../db').query('SELECT user_id, full_name, city, photo FROM profiles');
  const statuses = require('../db').query("SELECT user_id, status FROM portfolio_status WHERE status='verified'");
  const projects = require('../db').query('SELECT user_id FROM projects');
  const skills   = require('../db').query('SELECT user_id, name FROM skills');
  const education= require('../db').query('SELECT user_id, specialty, course FROM education');

  // Only verified ones
  const verifiedIds = new Set(statuses.map(s => String(s.user_id)));

  // Show verified AND employed portfolios on homepage
  const allGoodStatuses = require('../db').query(
    "SELECT user_id, status FROM portfolio_status WHERE status='verified' OR status='employed'"
  );
  const goodIds = new Set(allGoodStatuses.map(s => String(s.user_id)));

  const result = users
    .filter(u => goodIds.has(String(u.id)))
    .map(u => {
      const p  = profiles.find(p => String(p.user_id) === String(u.id)) || {};
      const pc = projects.filter(x => String(x.user_id) === String(u.id)).length;
      const sk = skills.filter(x => String(x.user_id) === String(u.id)).slice(0,4).map(x=>x.name);
      const ed = education.find(x => String(x.user_id) === String(u.id)) || {};
      return {
        id: u.id,
        full_name: p.full_name || 'Студент',
        photo: p.photo || null,
        city: p.city || '',
        specialty: ed.specialty || '',
        course: ed.course || '',
        skills: sk,
        project_count: pc
      };
    })
    // Sort: more projects first, then most recent (by id desc)
    .sort((a,b) => b.project_count - a.project_count || b.id - a.id)
    .slice(0, 6); // max 6 cards

  res.json(result);
});


module.exports = router;
