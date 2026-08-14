const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../db');
const config = require('../config/env');
const { requireAuth } = require('../middleware/requireAuth');

const router = express.Router();

const JWT_SECRET = config.jwt.secret;
const JWT_EXPIRES_IN = config.jwt.expiresIn || '7d';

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
      company_id: user.company_id || null,
      is_admin: user.is_admin
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

// 1. Registro de Usuário (Retorna o Usuário + Token)
router.post('/register', async (req, res) => {
  const { name, email, password, role, company_id } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Preencha nome, e-mail e senha.' });
  }

  try {
    const existingCheck = await db.query('SELECT id FROM users WHERE email = $1', [email]);
    
    if (existingCheck.rows.length > 0) {
      return res.status(409).json({ error: 'Já existe uma conta com esse e-mail.' });
    }

    // Hash da senha
    const hashedPassword = await bcrypt.hash(password, 10);
    const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    const userRole = role || 'USER';

    const insertQuery = `
      INSERT INTO users (name, email, password, color, role, company_id) 
      VALUES ($1, $2, $3, $4, $5, $6) 
      RETURNING id, company_id
    `;
    
    const result = await db.query(insertQuery, [name, email, hashedPassword, color, userRole, company_id || null]);
    const newUser = result.rows[0];
    const isAdmin = userRole === 'ADMIN';

    const userPayload = { 
      id: newUser.id, 
      name, 
      email, 
      color, 
      role: userRole, 
      company_id: newUser.company_id,
      is_admin: isAdmin 
    };

    // Gera o Token JWT para o novo usuário registrado
    const token = generateToken(userPayload);

    return res.status(201).json({ 
      user: userPayload,
      token 
    });

  } catch (err) {
    console.error('❌ Erro no registro:', err);
    return res.status(500).json({ error: 'Erro ao salvar usuário no banco de dados.' });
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

    // Busca o hash gravado (suporta coluna 'password' ou 'password_hash')
    const storedHash = row.password || row.password_hash;

    // Se a coluna veio vazia ou nula, evita o crash no bcrypt
    if (!storedHash) {
      console.error(`❌ O usuário ${email} não possui uma hash de senha válida no banco.`);
      return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
    }

    // Comparação de senha segura
    const isPasswordValid = await bcrypt.compare(password, storedHash);
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
    }

    const userRole = row.role || 'USER';
    const isAdmin = userRole === 'ADMIN';

    const userPayload = { 
      id: row.id, 
      name: row.name, 
      email: row.email, 
      color: row.color, 
      role: userRole,
      company_id: row.company_id,
      is_admin: isAdmin
    };

    // Gera o Token JWT
    const token = generateToken(userPayload);

    return res.json({ 
      user: userPayload,
      token 
    });

  } catch (err) {
    console.error('❌ Erro no login:', err);
    return res.status(500).json({ error: 'Erro interno ao autenticar.' });
  }
});

// 3. Checar Usuário Ativo / Validar Token (/me)
router.get('/me', requireAuth, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT id, name, email, color, role, company_id, avatar_url FROM users WHERE id = $1', 
      [req.user.id]
    );
    const user = result.rows[0];

    if (!user) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    user.is_admin = user.role === 'ADMIN';

    return res.json({ user });
  } catch (err) {
    console.error('❌ Erro ao buscar dados do usuário atual:', err);
    return res.status(500).json({ error: 'Erro ao validar sessão.' });
  }
});

// 4. Logout
router.post('/logout', (req, res) => {
  return res.json({ ok: true, message: 'Logout realizado com sucesso.' });
});

// 5. Listar usuários (Filtrado por Empresa do Usuário Logado)
router.get('/users', requireAuth, async (req, res) => {
  try {
    let queryText = 'SELECT id, name, email, color, role, company_id, avatar_url FROM users WHERE 1=1';
    const params = [];

    // Se não for admin global, só enxerga os usuários da mesma empresa
    if (!req.user.is_admin && req.user.company_id) {
      queryText += ' AND company_id = $1';
      params.push(req.user.company_id);
    }

    queryText += ' ORDER BY name ASC';

    const result = await db.query(queryText, params);
    return res.json(result.rows);
  } catch (err) {
    console.error('❌ Erro ao buscar usuários:', err);
    return res.status(500).json({ error: 'Erro ao buscar lista de usuários.' });
  }
});

module.exports = router;
