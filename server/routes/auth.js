const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { requireAuth } = require('../middleware/requireAuth');

const router = express.Router();

const JWT_SECRET = process.env.JWT_SECRET || 'redelicias_erp_secret_key_2026';
const JWT_EXPIRES_IN = '8h';

const PALETTE = ['#6366f1', '#ec4899', '#22c55e', '#f59e0b', '#06b6d4', '#a855f7'];

/**
 * Função utilitária para gerar o Token JWT
 */
function generateToken(user) {
  return jwt.sign(
    {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      is_admin: user.is_admin
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

// 1. Registro de Usuário (Retorna o Usuário + Token)
router.post('/register', async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Preencha nome, e-mail e senha.' });
  }

  try {
    const existingCheck = await db.query('SELECT id FROM users WHERE email = $1', [email]);
    
    if (existingCheck.rows.length > 0) {
      return res.status(409).json({ error: 'Já existe uma conta com esse e-mail.' });
    }

    // Hash assíncrono para melhor performance sob carga
    const hash = await bcrypt.hash(password, 10);
    const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    const userRole = role || 'VENDEDOR';

    const insertQuery = `
      INSERT INTO users (name, email, password_hash, color, role) 
      VALUES ($1, $2, $3, $4, $5) 
      RETURNING id, is_admin
    `;
    
    const result = await db.query(insertQuery, [name, email, hash, color, userRole]);
    const newUserId = result.rows[0].id;
    const isAdmin = result.rows[0].is_admin || userRole === 'ADMIN';

    const userPayload = { 
      id: newUserId, 
      name, 
      email, 
      color, 
      role: userRole, 
      is_admin: isAdmin 
    };

    // Gera o Token JWT para o novo usuário registrado
    const token = generateToken(userPayload);

    return res.status(201).json({ 
      user: userPayload,
      token 
    });

  } catch (err) {
    console.error('Erro detalhado no registro:', err);
    return res.status(500).json({ error: 'Erro no banco de dados ao salvar usuário.' });
  }
});

// 2. Login de Usuário (Gera Token JWT)
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'E-mail e senha são obrigatórios.' });
  }

  try {
    const result = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    const row = result.rows[0];

    if (!row) {
      return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
    }

    // Comparação de senha assíncrona
    const isPasswordValid = await bcrypt.compare(password, row.password_hash);
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
    }

    const userRole = row.role || (row.is_admin ? 'ADMIN' : 'VENDEDOR');

    const userPayload = { 
      id: row.id, 
      name: row.name, 
      email: row.email, 
      color: row.color, 
      role: userRole,
      is_admin: row.is_admin || userRole === 'ADMIN'
    };

    // Gera o Token JWT
    const token = generateToken(userPayload);

    return res.json({ 
      user: userPayload,
      token 
    });

  } catch (err) {
    console.error('Erro detalhado no login:', err);
    return res.status(500).json({ error: 'Erro no banco de dados.' });
  }
});

// 3. Checar Usuário Ativo / Validar Token (/me)
router.get('/me', requireAuth, async (req, res) => {
  try {
    // Busca dados atualizados diretamente do banco usando o ID do Token
    const result = await db.query('SELECT id, name, email, color, role, is_admin FROM users WHERE id = $1', [req.user.id]);
    const user = result.rows[0];

    if (!user) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    return res.json({ user });
  } catch (err) {
    console.error('Erro ao buscar dados do usuário atual:', err);
    return res.status(500).json({ error: 'Erro ao validar sessão.' });
  }
});

// 4. Logout (Instrução para o cliente remover o Token do LocalStorage)
router.post('/logout', (req, res) => {
  return res.json({ ok: true, message: 'Logout realizado com sucesso. Remova o token no cliente.' });
});

// 5. Listar todos os usuários (Protegido por Autenticação)
router.get('/users', requireAuth, async (req, res) => {
  try {
    const result = await db.query('SELECT id, name, email, color, role, is_admin FROM users ORDER BY id ASC');
    return res.json(result.rows);
  } catch (err) {
    console.error('Erro detalhado ao buscar usuários:', err);
    return res.status(500).json({ error: 'Erro ao buscar usuários.' });
  }
});

module.exports = router;
