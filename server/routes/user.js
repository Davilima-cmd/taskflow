const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../db');

// 1. Listar todos os usuários
router.get('/', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT 
        id, 
        name, 
        email, 
        color, 
        COALESCE(is_admin, FALSE) as is_admin, 
        COALESCE(role, CASE WHEN is_admin = TRUE THEN 'ADMIN' ELSE 'VENDEDOR' END) as role, 
        COALESCE(is_suspended, FALSE) as is_suspended, 
        limit_date, 
        created_at, 
        updated_at 
      FROM users 
      ORDER BY id ASC
    `);
    res.json(result.rows);
  } catch (err) {
    console.error('Erro ao buscar usuários:', err);
    res.status(500).json({ error: 'Erro no servidor ao buscar usuários.' });
  }
});

// 2. Criar novo usuário via Painel
router.post('/', async (req, res) => {
  const { name, email, password, role, limitDate, limit_date } = req.body;
  const finalLimitDate = limitDate || limit_date || '2999-12-31';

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

    // Define perfil e booleano de admin
    const userRole = role || 'VENDEDOR';
    const isAdmin = userRole === 'ADMIN';

    const result = await db.query(
      `INSERT INTO users (name, email, password_hash, role, is_admin, limit_date) 
       VALUES ($1, $2, $3, $4, $5, $6) 
       RETURNING id, name, email, role, is_admin, is_suspended, limit_date, created_at`,
      [name.toUpperCase(), email, passwordHash, userRole, isAdmin, finalLimitDate]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Erro ao criar usuário:', err);
    res.status(500).json({ error: 'Erro ao criar usuário no banco.' });
  }
});

// 3. Editar usuário e/ou redefinir senha
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, email, role, password, limitDate, limit_date } = req.body;
  const finalLimitDate = limitDate || limit_date || '2999-12-31';

  try {
    const userRole = role || 'VENDEDOR';
    const isAdmin = userRole === 'ADMIN';

    // Se uma nova senha for informada, atualiza com o novo hash
    if (password && password.trim() !== '') {
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(password, salt);

      const result = await db.query(
        `UPDATE users 
         SET name = $1, email = $2, role = $3, is_admin = $4, password_hash = $5, limit_date = $6, updated_at = CURRENT_TIMESTAMP 
         WHERE id = $7 
         RETURNING id, name, email, role, is_admin, is_suspended, limit_date, updated_at`,
        [name.toUpperCase(), email, userRole, isAdmin, passwordHash, finalLimitDate, id]
      );

      if (result.rows.length === 0) return res.status(404).json({ error: 'Usuário não encontrado.' });
      return res.json(result.rows[0]);
    } else {
      // Atualiza sem alterar a senha
      const result = await db.query(
        `UPDATE users 
         SET name = $1, email = $2, role = $3, is_admin = $4, limit_date = $5, updated_at = CURRENT_TIMESTAMP 
         WHERE id = $6 
         RETURNING id, name, email, role, is_admin, is_suspended, limit_date, updated_at`,
        [name.toUpperCase(), email, userRole, isAdmin, finalLimitDate, id]
      );

      if (result.rows.length === 0) return res.status(404).json({ error: 'Usuário não encontrado.' });
      return res.json(result.rows[0]);
    }
  } catch (err) {
    console.error('Erro ao atualizar usuário:', err);
    res.status(500).json({ error: 'Erro ao atualizar usuário no banco.' });
  }
});

// 4. Alternar status Desativado/Ativo (is_suspended)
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

// 5. Excluir usuário do sistema
router.delete('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const result = await db.query('DELETE FROM users WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }
    res.json({ message: 'Usuário excluído com sucesso.', id });
  } catch (err) {
    console.error('Erro ao excluir usuário:', err);
    res.status(500).json({ error: 'Erro ao excluir usuário do banco.' });
  }
});

module.exports = router;
