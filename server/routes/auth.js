const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db'); // Certifique-se de que o arquivo ../db exporte o pool do 'pg' (ex: const pool = new Pool(...))

const router = express.Router();

const PALETTE = ['#6366f1', '#ec4899', '#22c55e', '#f59e0b', '#06b6d4', '#a855f7'];

// Registro de Usuário
router.post('/register', async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Preencha nome, e-mail e senha.' });
  }

  try {
    // No PostgreSQL mudamos db.get para db.query e '?' para '$1'
    const existingCheck = await db.query('SELECT id FROM users WHERE email = $1', [email]);
    
    if (existingCheck.rows.length > 0) {
      return res.status(409).json({ error: 'Já existe uma conta com esse e-mail.' });
    }

    const hash = bcrypt.hashSync(password, 10);
    const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];

    // No Postgres usamos RETURNING id para pegar o ID gerado pelo SERIAL/UUID
    const insertQuery = `
      INSERT INTO users (name, email, password_hash, color) 
      VALUES ($1, $2, $3, $4) 
      RETURNING id
    `;
    
    const result = await db.query(insertQuery, [name, email, hash, color]);
    const newUserId = result.rows[0].id;

    const user = { id: newUserId, name, email, color };
    req.session.user = user;
    return res.json({ user });

  } catch (err) {
    console.error('Erro detalhado no registro:', err); // Exibe o erro real no log do Render
    return res.status(500).json({ error: 'Erro no banco de dados ao salvar usuário.' });
  }
});

// Login de Usuário
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  try {
    const result = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    const row = result.rows[0];

    if (!row || !bcrypt.compareSync(password, row.password_hash)) {
      return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
    }

    const user = { id: row.id, name: row.name, email: row.email, color: row.color };
    req.session.user = user;
    return res.json({ user });

  } catch (err) {
    console.error('Erro detalhado no login:', err);
    return res.status(500).json({ error: 'Erro no banco de dados.' });
  }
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
router.get('/users', async (req, res) => {
  try {
    const result = await db.query('SELECT id, name, email, color FROM users');
    return res.json(result.rows);
  } catch (err) {
    console.error('Erro detalhado ao buscar usuários:', err);
    return res.status(500).json({ error: 'Erro ao buscar usuários.' });
  }
});

module.exports = router;
