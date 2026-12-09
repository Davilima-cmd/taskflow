const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const db = require("../db");
const config = require("../config/env");
const companiesRepository = require("../modules/companies/companiesRepository");
const { requireAuth } = require("../middleware/requireAuth");
const rateLimit = require("../middleware/rateLimiter");

const router = express.Router();

const JWT_SECRET = config.jwt.secret;
const JWT_EXPIRES_IN = config.jwt.expiresIn || "7d";

const loginLimiter = rateLimit(5, 60000);
const registerLimiter = rateLimit(3, 3600000);


const PALETTE = [
  "#6366f1",
  "#ec4899",
  "#22c55e",
  "#f59e0b",
  "#06b6d4",
  "#a855f7",
];

const ROLE_PERMISSIONS = {
  ADMIN: [
    "*",
    "integracao.cliente.visualizar",
    "integracao.cliente.criar",
    "integracao.grupo.visualizar",
    "integracao.grupo.criar",
    "estoque.produto.visualizar",
    "estoque.produto.criar",
    "estoque.produto.editar",
    "estoque.produto.remover",
    "estoque.armazem.visualizar",
    "estoque.armazem.criar",
    "estoque.saldo.visualizar",
    "estoque.movimento.criar",
    "faturamento.visualizar",
    "faturamento.criar",
    "faturamento.editar",
    "faturamento.remover",
    "compras.visualizar",
    "compras.criar",
    "compras.editar",
    "compras.remover",
    "industria.visualizar",
    "industria.criar",
    "industria.editar",
    "industria.remover",
  ],
  VENDEDOR: [
    "integracao.cliente.visualizar",
    "integracao.cliente.criar",
    "integracao.grupo.visualizar",
  ],
  COMPRADOR: [
    "integracao.grupo.visualizar",
    "estoque.produto.visualizar",
    "estoque.armazem.visualizar",
    "compras.visualizar",
    "compras.criar",
    "compras.editar",
    "industria.visualizar",
  ],
  FINANCEIRO: [
    "integracao.cliente.visualizar",
    "integracao.fornecedor.visualizar",
    "faturamento.visualizar",
    "faturamento.criar",
    "faturamento.editar",
    "faturamento.remover",
    "compras.visualizar",
  ],
  ESTOQUISTA: [
    "estoque.produto.visualizar",
    "estoque.produto.editar",
    "estoque.armazem.visualizar",
    "estoque.saldo.visualizar",
    "estoque.movimento.criar",
    "industria.visualizar",
    "industria.criar",
    "industria.editar",
  ],
};

function getPermissionsForRole(role) {
  const normalizedRole = String(role || "USER").toUpperCase();
  return ROLE_PERMISSIONS[normalizedRole] || [];
}

function generateToken(user) {
  const permissions = Array.isArray(user.permissions)
    ? user.permissions
    : getPermissionsForRole(user.role);

  return jwt.sign(
    {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      company_id: user.company_id || null,
      tenant_id: user.company_id || user.tenant_id || null,
      is_admin: user.is_admin,
      permissions,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN },
  );
}

// 1. Registro de Usuário (Retorna o Usuário + Token)
router.post("/register", registerLimiter, async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: "Preencha nome, e-mail e senha." });
  }

  try {
    const existingCheck = await db.query(
      "SELECT id FROM users WHERE email = $1",
      [email],
    );

    if (existingCheck.rows.length > 0) {
      return res
        .status(409)
        .json({ error: "Já existe uma conta com esse e-mail." });
    }

    // Vínculo automático de empresa: nunca aceito via request body.
    // Só é possível resolver sem ambiguidade quando existe exatamente uma empresa ativa.
    const companies = await companiesRepository.findAll();
    if (companies.length !== 1) {
      return res.status(409).json({
        error:
          "Não foi possível vincular automaticamente a uma empresa. Peça a um administrador para concluir seu cadastro.",
      });
    }
    const companyId = companies[0].id;

    // Hash da senha
    const hashedPassword = await bcrypt.hash(password, 10);
    const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    const userRole = "VENDEDOR";

    const insertQuery = `
      INSERT INTO users (name, email, password_hash, color, role, company_id, is_admin)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id, company_id
    `;

    const result = await db.query(insertQuery, [
      name,
      email,
      hashedPassword,
      color,
      userRole,
      companyId,
      false,
    ]);
    const newUser = result.rows[0];
    const userPayload = {
      id: newUser.id,
      name,
      email,
      color,
      role: userRole,
      company_id: newUser.company_id,
      is_admin: false,
    };

    // Gera o Token JWT para o novo usuário registrado
    const token = generateToken(userPayload);

    return res.status(201).json({
      user: userPayload,
      token,
    });
  } catch (err) {
    console.error("❌ Erro no registro:", err);
    return res
      .status(500)
      .json({ error: "Erro ao salvar usuário no banco de dados." });
  }
});

// 2. Login de Usuário (Gera Token JWT)
router.post("/login", loginLimiter, async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: "E-mail e senha são obrigatórios." });
  }

  try {
    const result = await db.query("SELECT * FROM users WHERE email = $1", [
      email,
    ]);
    const row = result.rows[0];

    if (!row) {
      return res.status(401).json({ error: "E-mail ou senha inválidos." });
    }

    // Busca o hash gravado (suporta coluna 'password' ou 'password_hash')
    const storedHash = row.password || row.password_hash;

    // Se a coluna veio vazia ou nula, evita o crash no bcrypt
    if (!storedHash) {
      console.error(
        `❌ O usuário ${email} não possui uma hash de senha válida no banco.`,
      );
      return res.status(401).json({ error: "E-mail ou senha inválidos." });
    }

    // Comparação de senha segura
    const isPasswordValid = await bcrypt.compare(password, storedHash);
    if (!isPasswordValid) {
      return res.status(401).json({ error: "E-mail ou senha inválidos." });
    }

    const userRole = row.role || "USER";
    const isAdmin = userRole === "ADMIN";

    const userPayload = {
      id: row.id,
      name: row.name,
      email: row.email,
      color: row.color,
      role: userRole,
      company_id: row.company_id,
      tenant_id: row.company_id || row.tenant_id || null,
      is_admin: isAdmin,
      permissions: getPermissionsForRole(userRole),
    };

    // Gera o Token JWT
    const token = generateToken(userPayload);

    return res.json({
      user: userPayload,
      token,
    });
  } catch (err) {
    console.error("❌ Erro no login:", err);
    return res.status(500).json({ error: "Erro interno ao autenticar." });
  }
});

// 3. Checar Usuário Ativo / Validar Token (/me)
router.get("/me", requireAuth, async (req, res) => {
  try {
    const result = await db.query(
      "SELECT id, name, email, color, role, company_id, avatar_url FROM users WHERE id = $1",
      [req.user.id],
    );
    const user = result.rows[0];

    if (!user) {
      return res.status(404).json({ error: "Usuário não encontrado." });
    }

    user.is_admin = user.role === "ADMIN";

    return res.json({ user });
  } catch (err) {
    console.error("❌ Erro ao buscar dados do usuário atual:", err);
    return res.status(500).json({ error: "Erro ao validar sessão." });
  }
});

// 4. Logout
router.post("/logout", (req, res) => {
  return res.json({ ok: true, message: "Logout realizado com sucesso." });
});

// 5. Listar usuários (Filtrado por Empresa do Usuário Logado)
router.get("/users", requireAuth, async (req, res) => {
  try {
    let queryText =
      "SELECT id, name, email, color, role, company_id, avatar_url FROM users WHERE 1=1";
    const params = [];

    // Se não for admin global, só enxerga os usuários da mesma empresa
    if (!req.user.is_admin && req.user.company_id) {
      queryText += " AND company_id = $1";
      params.push(req.user.company_id);
    }

    queryText += " ORDER BY name ASC";

    const result = await db.query(queryText, params);
    return res.json(result.rows);
  } catch (err) {
    console.error("❌ Erro ao buscar usuários:", err);
    return res.status(500).json({ error: "Erro ao buscar lista de usuários." });
  }
});

module.exports = router;
