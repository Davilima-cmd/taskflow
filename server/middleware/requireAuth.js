const jwt = require("jsonwebtoken");
const config = require("../config/env");
const { isGlobalAdmin, resolveCompanyId, tenantError } = require("../utils/tenant");

const JWT_SECRET = config.jwt.secret;

/**
 * Middleware para validar a autenticação via JWT
 */
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res
      .status(401)
      .json({ error: "Token de autenticação não fornecido." });
  }

  const parts = authHeader.split(" ");

  if (parts.length !== 2) {
    return res
      .status(401)
      .json({ error: "Erro no formato do Token. Use: Bearer <token>" });
  }

  const [scheme, token] = parts;

  if (!/^Bearer$/i.test(scheme)) {
    return res.status(401).json({ error: "Token malformatado." });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);

    req.user = {
      id: decoded.id,
      email: decoded.email,
      name: decoded.name,
      role: decoded.role,
      company_id: decoded.company_id || decoded.companyId || null,
      tenant_id:
        decoded.tenant_id || decoded.company_id || decoded.companyId || null,
      is_admin: decoded.is_admin || decoded.role === "ADMIN",
      permissions: Array.isArray(decoded.permissions)
        ? decoded.permissions
        : [],
    };

    return next();
  } catch (err) {
    return res
      .status(401)
      .json({ error: "Token inválido ou expirado. Faça login novamente." });
  }
}

function requireRole(allowedRoles = []) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: "Usuário não autenticado." });
    }

    const hasPermission =
      allowedRoles.includes(req.user.role) || req.user.is_admin;

    if (!hasPermission) {
      return res
        .status(403)
        .json({
          error: "Acesso negado. Perfil sem permissão para esta operação.",
        });
    }

    return next();
  };
}

function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: "Usuário não autenticado." });
    }

    const explicitPermissions = new Set(
      Array.isArray(req.user.permissions) ? req.user.permissions : [],
    );
    const roleName = String(req.user.role || "").toUpperCase();
    const isAdmin = Boolean(req.user.is_admin) || roleName === "ADMIN";

    if (
      isAdmin ||
      explicitPermissions.has(permission) ||
      explicitPermissions.has("*")
    ) {
      return next();
    }

    return res
      .status(403)
      .json({ error: `Permissão necessária: ${permission}` });
  };
}

/**
 * Garante contexto de empresa (multi-tenant) nas rotas de negócio.
 *
 * Motivo: o padrão antigo dos repositories era `if (companyId) { filtra por
 * company_id }`. Quando o usuário não tinha empresa vinculada, o filtro era
 * simplesmente omitido e a consulta devolvia dados de TODAS as empresas.
 * Este middleware fecha essa brecha na entrada da API: sem empresa vinculada e
 * sem ser ADMIN global, a requisição é negada antes de tocar o banco.
 */
function requireCompany(req, res, next) {
  const user = req.user;
  if (!user) {
    return res.status(401).json({ error: "Usuário não autenticado." });
  }

  const companyId = resolveCompanyId(user);
  if (companyId) {
    req.companyId = companyId;
    return next();
  }

  if (isGlobalAdmin(user)) {
    // Admin global (operador da plataforma) pode operar sem empresa vinculada.
    req.companyId = null;
    return next();
  }

  const error = tenantError(
    "Usuário sem empresa vinculada. Solicite a um administrador o vínculo do usuário a uma empresa.",
  );
  return res.status(error.statusCode).json({ error: error.message });
}

module.exports = {
  requireAuth,
  requireCompany,
  requireRole,
  requirePermission,
};
