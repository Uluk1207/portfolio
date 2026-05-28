const express = require('express');
const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');
const { query, run } = require('../db');
const { authMiddleware } = require('../middleware/auth');
const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '../public/uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    cb(null, 'photo_' + req.user.id + '_' + Date.now() + ext);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new Error('Только JPG, PNG, WEBP форматы'));
  }
});

// POST /api/upload/photo
router.post('/photo', authMiddleware, upload.single('photo'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Файл не выбран' });

  const photoUrl = '/uploads/' + req.file.filename;
  const uid = req.user.id;

  // Delete old photo file if exists
  const existing = query('SELECT photo FROM profiles WHERE user_id=?', [uid])[0];
  if (existing?.photo) {
    const oldFile = path.join(__dirname, '../public', existing.photo);
    if (fs.existsSync(oldFile)) {
      try { fs.unlinkSync(oldFile); } catch(e) {}
    }
  }

  // Save new photo path to DB
  const profile = query('SELECT id FROM profiles WHERE user_id=?', [uid]);
  if (profile.length) {
    run('UPDATE profiles SET photo=? WHERE user_id=?', [photoUrl, uid]);
  } else {
    run('INSERT OR IGNORE INTO profiles (user_id, photo) VALUES (?,?)', [uid, photoUrl]);
  }

  res.json({ photo: photoUrl, message: 'Фото обновлено' });
});

module.exports = router;
