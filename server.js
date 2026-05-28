const express = require('express');
const cors = require('cors');
const path = require('path');
const { getDb } = require('./db');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

async function startServer() {
  await getDb();
  console.log('Database initialized');

  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/portfolio', require('./routes/portfolio'));
  app.use('/api/admin', require('./routes/admin'));
  app.use('/api/pdf', require('./routes/pdf'));
  app.use('/api/upload', require('./routes/upload'));

  // Serve HTML pages
  app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
  app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'login.html')));
  app.get('/register', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'register.html')));
  app.get('/dashboard', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'dashboard.html')));
  app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'admin.html')));
  app.get('/portfolio/:id', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'public-profile.html')));

  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
}

startServer().catch(console.error);
