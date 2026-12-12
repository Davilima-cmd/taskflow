const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const db = require("../db");
const config = require("../config/env");
const companiesRepository = require("../modules/companies/companiesRepository");
const { requireAuth } = require("../middleware/requireAuth");
const {
  getPermissionsForRole,
  resolveEffectivePermissions,
  normalizePermissionList,
  groupPermissionRows,
  PERMISSION_CATALOG,
  requirePermission,
} = require("../utils/permissoes");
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

// Pacotes por cargo, catálogo e resolução de permissões efetivas vivem em
// server/utils/permissoes.js (módulo puro, testável no CI). O mapa antigo
// ficava aqui; o conteúdo foi movido sem mudança de comportamento, com os
// acréscimos do Passo 6: cargo GERENTE (antes referenciado mas inexistente),
// permissões pedidos.* e integracao.fornecedor.* / usuario.* / permissoes.*.

function generateToken(user) {
  // Permissões DO USUÁRIO quando ele já foi configurado no painel
  // (permissoes_personalizadas); senão, o pacote do cargo. O comportamento
  // para usuários sem permissões explícitas não muda.
  const permissions = resolveEffectivePermissions(user);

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

/**
 * Permissões explícitas de um usuário (migration 009).
 *
 * Devolve `{ permissions: [codigos], personalizadas: bool }`. Falha
 * fechada para o pacote do cargo: se as tabelas ainda não existem
 * (migration 009 pendente) ou a consulta falha, devolve lista vazia +
 * `personalizadas: false` e o login segue com o pacote do cargo — o
 * login nunca pode quebrar por causa do painel de permissões.
 */
async function loadUserPermissions(userId) {
  try {
    const flagResult = await db.query(
      "SELECT permissoes_personalizadas FROM users WHERE id = $1",
      [userId],
    );
    const flagRow = flagResult.rows[0];
    const personalizadas = Boolean(
      flagRow && flagRow.permissoes_personalizadas,
    );

    const permResult = await db.query(
      `SELECT p.codigo
         FROM usuario_permissoes up
         JOIN permissoes p ON p.id = up.permissao_id
        WHERE up.user_id = $1
        ORDER BY p.codigo`,
      [userId],
    );
    return {
      permissions: permResult.rows.map((r) => r.codigo),
      personalizadas,
    };
  } catch (err) {
    console.warn(
      "⚠️ Não foi possível carregar permissões explícitas do usuário " +
        `${userId} (seguindo com o pacote do cargo): ${err.message}`,
    );
    return { permissions: [], personalizadas: false };
  }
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

    // Permissões DO USUÁRIO (tabela usuario_permissoes, migration 009).
    // Sem configuração explícita, loadUserPermissions devolve lista vazia
    // + personalizadas=false e o token leva o pacote do cargo.
    const explicit = await loadUserPermissions(row.id);

    const userPayload = {
      id: row.id,
      name: row.name,
      email: row.email,
      color: row.color,
      role: userRole,
      company_id: row.company_id,
      tenant_id: row.company_id || row.tenant_id || null,
      is_admin: isAdmin,
      permissoes_personalizadas: explicit.personalizadas,
      permissions: resolveEffectivePermissions({
        role: userRole,
        permissions: explicit.permissions,
        permissoes_personalizadas: explicit.personalizadas,
      }),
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

// 6. Catálogo de permissões (painel de controle de usuários).
// Fonte: tabela `permissoes` (migration 009); sem ela, o catálogo
// estático de server/utils/permissoes.js.
router.get("/permissoes/catalogo", requireAuth, async (req, res) => {
  try {
    const result = await db.query(
      "SELECT codigo, modulo, descricao FROM permissoes ORDER BY modulo, codigo",
    );
    if (!result.rows.length) return res.json(PERMISSION_CATALOG);
    return res.json(groupPermissionRows(result.rows));
  } catch (err) {
    return res.json(PERMISSION_CATALOG);
  }
});

// 7. Permissões de um usuário (painel de controle).
// Só quem pode gerenciar permissões (ADMIN tem "*" e passa). O alvo tem
// que ser da mesma empresa, salvo admin global.
router.get(
  "/users/:id/permissoes",
  requireAuth,
  requirePermission("integracao.permissoes.gerenciar"),
  async (req, res) => {
    const userId = Number.parseInt(req.params.id, 10);
    if (!userId) {
      return res.status(400).json({ error: "Usuário inválido." });
    }
    try {
      const target = await db.query(
        "SELECT id, name, email, role, company_id FROM users WHERE id = $1",
        [userId],
      );
      const targetUser = target.rows[0];
      if (!targetUser) {
        return res.status(404).json({ error: "Usuário não encontrado." });
      }
      if (
        !req.user.is_admin &&
        req.user.company_id &&
        targetUser.company_id !== req.user.company_id
      ) {
        return res
          .status(403)
          .json({ error: "Usuário de outra empresa." });
      }

      const explicit = await loadUserPermissions(userId);
      return res.json({
        user: {
          id: targetUser.id,
          name: targetUser.name,
          email: targetUser.email,
          role: targetUser.role,
        },
        permissoes_personalizadas: explicit.personalizadas,
        permissoes_explicitas: explicit.permissions,
        permissoes: resolveEffectivePermissions({
          role: targetUser.role,
          permissions: explicit.permissions,
          permissoes_personalizadas: explicit.personalizadas,
        }),
        pacote_cargo: getPermissionsForRole(targetUser.role),
      });
    } catch (err) {
      console.error("❌ Erro ao buscar permissões do usuário:", err);
      return res
        .status(500)
        .json({ error: "Erro ao buscar permissões do usuário." });
    }
  },
);

// 8. Salvar permissões de um usuário (painel de controle).
// Substitui o conjunto explícito em transação e liga o flag
// `permissoes_personalizadas`: a partir daqui o login usa exatamente
// esta lista. Códigos desconhecidos rejeitam a requisição (400).
// A permissão passa a valer no próximo login (o JWT atual, de 7 dias,
// continua com as permissões de quando foi emitido).
router.put(
  "/users/:id/permissoes",
  requireAuth,
  requirePermission("integracao.permissoes.gerenciar"),
  async (req, res) => {
    const userId = Number.parseInt(req.params.id, 10);
    if (!userId) {
      return res.status(400).json({ error: "Usuário inválido." });
    }
    if (!req.body || !Array.isArray(req.body.permissoes)) {
      return res
        .status(400)
        .json({ error: "permissoes deve ser uma lista de códigos." });
    }
    const { valid, invalid } = normalizePermissionList(req.body.permissoes);
    if (invalid.length > 0) {
      return res.status(400).json({
        error: `Permissões desconhecidas: ${invalid.join(", ")}`,
      });
    }
    try {
      const target = await db.query(
        "SELECT id, name, email, role, company_id FROM users WHERE id = $1",
        [userId],
      );
      const targetUser = target.rows[0];
      if (!targetUser) {
        return res.status(404).json({ error: "Usuário não encontrado." });
      }
      if (
        !req.user.is_admin &&
        req.user.company_id &&
        targetUser.company_id !== req.user.company_id
      ) {
        return res
          .status(403)
          .json({ error: "Usuário de outra empresa." });
      }

      await db.transaction(async ({ query }) => {
        await query("DELETE FROM usuario_permissoes WHERE user_id = $1", [
          userId,
        ]);
        for (const codigo of valid) {
          await query(
            `INSERT INTO usuario_permissoes
               (user_id, permissao_id, company_id, concedida_por)
             SELECT $1, id, $2, $3 FROM permissoes WHERE codigo = $4`,
            [userId, targetUser.company_id, req.user.id, codigo],
          );
        }
        await query(
          "UPDATE users SET permissoes_personalizadas = 1 WHERE id = $1",
          [userId],
        );
      });

      return res.json({
        user: {
          id: targetUser.id,
          name: targetUser.name,
          email: targetUser.email,
          role: targetUser.role,
        },
        permissoes_personalizadas: true,
        permissoes_explicitas: valid,
        permissoes: valid,
        pacote_cargo: getPermissionsForRole(targetUser.role),
      });
    } catch (err) {
      console.error("❌ Erro ao salvar permissões do usuário:", err);
      return res
        .status(500)
        .json({ error: "Erro ao salvar permissões do usuário." });
    }
  },
);

module.exports = router;
module.exports.generateToken = generateToken;
module.exports.loadUserPermissions = loadUserPermissions;
module.exports.getPermissionsForRole = getPermissionsForRole;
module.exports.resolveEffectivePermissions = resolveEffectivePermissions;
