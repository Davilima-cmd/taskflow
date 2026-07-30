const jwt = require('jsonwebtoken');

// Chave secreta JWT (Recomendado colocar no seu arquivo .env como JWT_SECRET)
const JWT_SECRET = process.env.JWT_SECRET || 'redelicias_erp_secret_key_2026';

/**
 * Middleware para validar a autenticação via JWT
 */
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  // 1. Verifica se o cabeçalho Authorization foi fornecido
  if (!authHeader) {
    return res.status(401).json({ error: 'Token de autenticação não fornecido.' });
  }

  // 2. Extrai o token do formato "Bearer <TOKEN>"
  const parts = authHeader.split(' ');

  if (parts.length !== 2) {
    return res.status(401).json({ error: 'Erro no formato do Token. Use: Bearer <token>' });
  }

  const [scheme, token] = parts;

  if (!/^Bearer$/i.test(scheme)) {
    return res.status(401).json({ error: 'Token malformatado.' });
  }

  // 3. Valida a assinatura e expiração do token
  try {
    const decoded = jwt.verify(token, JWT_SECRET);

    // Injeta os dados do usuário autenticado e perfil na requisição
    req.user = {
      id: decoded.id,
      email: decoded.email,
      name: decoded.name,
      role: decoded.role, // Ex: 'ADMIN', 'GERENTE', 'CAIXA', 'OPERADOR'
      is_admin: decoded.is_admin || decoded.role === 'ADMIN'
    };

    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Token inválido ou expirado. Faça login novamente.' });
  }
}

/**
 * Middleware para restrição por cargos/perfis (RBAC)
 * Exemplo de uso nas rotas: requireRole(['ADMIN', 'GERENTE'])
 */
function requireRole(allowedRoles = []) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Usuário não autenticado.' });
    }

    const hasPermission = allowedRoles.includes(req.user.role) || req.user.is_admin;

    if (!hasPermission) {
      return res.status(403).json({ error: 'Acesso negado. Perfil sem permissão para esta operação.' });
    }

    return next();
  };
}

module.exports = {
  requireAuth,
  requireRole
};
