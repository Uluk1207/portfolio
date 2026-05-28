const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { query, run } = require('../db');
const { SECRET } = require('../middleware/auth');
const router = express.Router();

router.post('/register', async (req, res) => {
  const { email, password, full_name } = req.body;
  if (!email || !password || !full_name) return res.status(400).json({ error: 'Заполните все поля' });
  if (password.length < 6) return res.status(400).json({ error: 'Пароль минимум 6 символов' });
  const exists = query('SELECT id FROM users WHERE email=?', [email]);
  if (exists.length) return res.status(400).json({ error: 'Email уже используется' });
  const hash = bcrypt.hashSync(password, 10);
  const r = run('INSERT OR IGNORE INTO users (email, password, role, is_active) VALUES (?,?,?,?)', [email, hash, 'student', 1]);
  const uid = r.lastInsertRowid;
  run('INSERT OR IGNORE INTO profiles (user_id, full_name) VALUES (?,?)', [uid, full_name]);
  run('INSERT OR IGNORE INTO portfolio_status (user_id, status) VALUES (?,?)', [uid, 'draft']);
  const token = jwt.sign({ id: uid, email, role: 'student' }, SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: uid, email, role: 'student', full_name } });
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Введите email и пароль' });
  const users = query('SELECT * FROM users WHERE email=?', [email]);
  if (!users.length) return res.status(400).json({ error: 'Пользователь не найден' });
  const user = users[0];
  if (user.is_active === 0) return res.status(400).json({ error: 'Аккаунт заблокирован' });
  if (!bcrypt.compareSync(password, user.password)) return res.status(400).json({ error: 'Неверный пароль' });
  const profiles = query('SELECT full_name FROM profiles WHERE user_id=?', [user.id]);
  const full_name = profiles[0]?.full_name || '';
  const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, email: user.email, role: user.role, full_name } });
});

router.post('/reset-password', (req, res) => {
  const { email } = req.body;
  const users = query('SELECT id FROM users WHERE email=?', [email]);
  if (!users.length) return res.status(400).json({ error: 'Email не найден' });
  res.json({ message: 'Инструкции отправлены на email' });
});

module.exports = router;
