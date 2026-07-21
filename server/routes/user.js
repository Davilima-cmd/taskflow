const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../db');

// 1. Listar todos os usuários
router.get('/', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT id, name, email, color, is_admin, is_suspended, limit_date, created_at, updated_at 
      FROM users ORDER BY id ASC
    `);
    res.json(result.rows);
  } catch (err) {
    console.error('Erro ao buscar usuários:', err);
    res.status(500).json({ error: 'Erro no servidor ao buscar usuários.' });
  }
});

// 2. Criar novo usuário via Painel
router.post('/', async (req, res) => {
  const { name, email, password, isAdmin, limitDate } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Nome, email e senha são obrigatórios.' });
  }

  try {
    const userCheck = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    if (userCheck.rows.length > 0) {
      return res.status(400).json({ error: 'Este e-mail já está cadastrado.' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const result = await db.query(
      `INSERT INTO users (name, email, password_hash, is_admin, limit_date) 
       VALUES ($1, $2, $3, $4, $5) 
       RETURNING id, name, email, is_admin, is_suspended, limit_date, created_at`,
      [name.toUpperCase(), email, passwordHash, isAdmin || false, limitDate || '2999-12-31']
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Erro ao criar usuário:', err);
    res.status(500).json({ error: 'Erro ao criar usuário no banco.' });
  }
});

// 3. Alternar status Desativado/Ativo (is_suspended)
router.patch('/:id/toggle-status', async (req, res) => {
  const { id } = req.params;
  try {
    const result = await db.query(
      `UPDATE users 
       SET is_suspended = NOT is_suspended, updated_at = CURRENT_TIMESTAMP 
       WHERE id = $1 RETURNING id, is_suspended, updated_at`,
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Erro ao alterar status:', err);
    res.status(500).json({ error: 'Erro ao atualizar usuário.' });
  }
});

module.exports = router;
