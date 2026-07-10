const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');

const router = express.Router();

const PALETTE = ['#6366f1', '#ec4899', '#22c55e', '#f59e0b', '#06b6d4', '#a855f7'];

// Registro de Usuário
router.post('/register', (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Preencha nome, e-mail e senha.' });
  }

  // Consulta assíncrona real
  db.get('SELECT id FROM users WHERE email = ?', [email], (err, existing) => {
    if (err) return res.status(500).json({ error: 'Erro no banco de dados.' });
    if (existing) {
      return res.status(409).json({ error: 'Já existe uma conta com esse e-mail.' });
    }

    const hash = bcrypt.hashSync(password, 10);
    const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];

    db.run(
      'INSERT INTO users (name, email, password_hash, color) VALUES (?, ?, ?, ?)',
      [name, email, hash, color],
      function (err) {
        if (err) return res.status(500).json({ error: 'Erro ao salvar usuário.' });

        const user = { id: this.lastID, name, email, color };
        req.session.user = user;
        res.json({ user });
      }
    );
  });
});

// Login de Usuário
router.post('/login', (req, res) => {
  const { email, password } = req.body;

  db.get('SELECT * FROM users WHERE email = ?', [email], (err, row) => {
    if (err) return res.status(500).json({ error: 'Erro no banco de dados.' });
    if (!row || !bcrypt.compareSync(password, row.password_hash)) {
      return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
    }

    const user = { id: row.id, name: row.name, email: row.email, color: row.color };
    req.session.user = user;
    res.json({ user });
  });
});

// Logout
router.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

// Checar sessão ativa
router.get('/me', (req, res) => {
  res.json({ user: req.session.user || null });
});

// Listar todos os usuários
router.get('/users', (req, res) => {
  db.all('SELECT id, name, email, color FROM users', [], (err, rows) => {
    if (err) return res.status(500).json({ error: 'Erro ao buscar usuários.' });
    res.json(rows);
  });
});

module.exports = router;