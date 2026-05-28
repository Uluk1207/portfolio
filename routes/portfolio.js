const express = require('express');
const { query, run } = require('../db');
const { authMiddleware } = require('../middleware/auth');
const router = express.Router();

// Get my portfolio
router.get('/me', authMiddleware, (req, res) => {
  const uid = req.user.id;
  const profile     = query('SELECT * FROM profiles WHERE user_id=?', [uid])[0] || {};
  const education   = query('SELECT * FROM education WHERE user_id=?', [uid]);
  const skills      = query('SELECT * FROM skills WHERE user_id=?', [uid]);
  const projects    = query('SELECT * FROM projects WHERE user_id=?', [uid]);
  const achievements= query('SELECT * FROM achievements WHERE user_id=?', [uid]);
  const experience  = query('SELECT * FROM experience WHERE user_id=?', [uid]);
  const status      = query('SELECT * FROM portfolio_status WHERE user_id=?', [uid])[0] || { status: 'draft' };
  res.json({ profile, education, skills, projects, achievements, experience, status });
});

// Update profile
router.put('/profile', authMiddleware, (req, res) => {
  const { full_name, bio, phone, city, github, linkedin, telegram } = req.body;
  const uid = req.user.id;
  const existing = query('SELECT id FROM profiles WHERE user_id=?', [uid]);
  if (existing.length) {
    run('UPDATE profiles SET full_name=?, bio=?, phone=?, city=?, github=?, linkedin=?, telegram=? WHERE user_id=?',
      [full_name||'', bio||'', phone||'', city||'', github||'', linkedin||'', telegram||'', uid]);
  } else {
    run('INSERT OR IGNORE INTO profiles (user_id, full_name, bio, phone, city, github, linkedin, telegram) VALUES (?,?,?,?,?,?,?,?)',
      [uid, full_name||'', bio||'', phone||'', city||'', github||'', linkedin||'', telegram||'']);
  }
  res.json({ message: 'Профиль обновлён' });
});

// Education
router.post('/education', authMiddleware, (req, res) => {
  const { institution, specialty, course, year_start, year_end } = req.body;
  const r = run('INSERT OR IGNORE INTO education (user_id, institution, specialty, course, year_start, year_end) VALUES (?,?,?,?,?,?)',
    [req.user.id, institution, specialty, course, year_start, year_end]);
  res.json({ id: r.lastInsertRowid });
});
router.delete('/education/:id', authMiddleware, (req, res) => {
  run('DELETE FROM education WHERE id=?', [req.params.id]);
  res.json({ message: 'ok' });
});

// Skills
router.post('/skills', authMiddleware, (req, res) => {
  const { name, category, level } = req.body;
  const r = run('INSERT OR IGNORE INTO skills (user_id, name, category, level) VALUES (?,?,?,?)',
    [req.user.id, name, category || 'general', level || 50]);
  res.json({ id: r.lastInsertRowid });
});
router.delete('/skills/:id', authMiddleware, (req, res) => {
  run('DELETE FROM skills WHERE id=?', [req.params.id]);
  res.json({ message: 'ok' });
});

// Projects
router.post('/projects', authMiddleware, (req, res) => {
  const { title, description, type, technologies, url } = req.body;
  const r = run('INSERT OR IGNORE INTO projects (user_id, title, description, type, technologies, url) VALUES (?,?,?,?,?,?)',
    [req.user.id, title, description, type, technologies, url]);
  res.json({ id: r.lastInsertRowid });
});
router.delete('/projects/:id', authMiddleware, (req, res) => {
  run('DELETE FROM projects WHERE id=?', [req.params.id]);
  res.json({ message: 'ok' });
});

// Achievements
router.post('/achievements', authMiddleware, (req, res) => {
  const { title, type, date, description } = req.body;
  const r = run('INSERT OR IGNORE INTO achievements (user_id, title, type, date, description) VALUES (?,?,?,?,?)',
    [req.user.id, title, type, date, description]);
  res.json({ id: r.lastInsertRowid });
});
router.delete('/achievements/:id', authMiddleware, (req, res) => {
  run('DELETE FROM achievements WHERE id=?', [req.params.id]);
  res.json({ message: 'ok' });
});

// Experience
router.post('/experience', authMiddleware, (req, res) => {
  const { company, position, type, date_start, date_end, description } = req.body;
  const r = run('INSERT OR IGNORE INTO experience (user_id, company, position, type, date_start, date_end, description) VALUES (?,?,?,?,?,?,?)',
    [req.user.id, company, position, type, date_start, date_end, description]);
  res.json({ id: r.lastInsertRowid });
});
router.delete('/experience/:id', authMiddleware, (req, res) => {
  run('DELETE FROM experience WHERE id=?', [req.params.id]);
  res.json({ message: 'ok' });
});

// Submit for review
router.post('/submit', authMiddleware, (req, res) => {
  const uid = req.user.id;
  const existing = query('SELECT user_id FROM portfolio_status WHERE user_id=?', [uid]);
  if (existing.length) {
    run('UPDATE portfolio_status SET status=? WHERE user_id=?', ['pending', uid]);
  } else {
    run('INSERT OR IGNORE INTO portfolio_status (user_id, status) VALUES (?,?)', [uid, 'pending']);
  }
  res.json({ message: 'Портфолио отправлено на проверку' });
});

// Public portfolio
router.get('/public/:userId', (req, res) => {
  const uid = req.params.userId;
  const status = query('SELECT status FROM portfolio_status WHERE user_id=?', [uid])[0];
  if (!status || status.status === 'draft') return res.status(404).json({ error: 'Портфолио не найдено' });
  const profile     = query('SELECT * FROM profiles WHERE user_id=?', [uid])[0] || {};
  const education   = query('SELECT * FROM education WHERE user_id=?', [uid]);
  const skills      = query('SELECT * FROM skills WHERE user_id=?', [uid]);
  const projects    = query('SELECT * FROM projects WHERE user_id=?', [uid]);
  const achievements= query('SELECT * FROM achievements WHERE user_id=?', [uid]);
  const experience  = query('SELECT * FROM experience WHERE user_id=?', [uid]);
  res.json({ profile, education, skills, projects, achievements, experience, status });
});

module.exports = router;
