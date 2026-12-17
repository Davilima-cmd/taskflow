/**
 * Helpers de contexto multiempresa (multi-tenant).
 * Regra: dados de uma empresa nunca sao consultados sem contexto explicito.
 * Excecao: endpoints administrativos com contrato de visao consolidada.
 */

function toPositiveInt(value) {
  // parseInt('12abc') e parseInt('12.5') retornariam 12, trocando o tenant
  // solicitado por outro. Aceitar somente inteiros decimais inteiros seguros.
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const raw = String(value).trim();
  if (!/^[0-9]+$/.test(raw)) return null;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function isGlobalAdmin(user) {
  if (!user) return false;
  if (user.is_admin === true) return true;
  return String(user.role || '').toUpperCase() === 'ADMIN';
}

/** company_id do token/sessao. */
function resolveCompanyId(user) {
  if (!user) return null;
  return toPositiveInt(user.company_id ?? user.tenant_id);
}

function tenantError(message, statusCode = 403) {
  return Object.assign(new Error(message), { statusCode });
}

function requireCompany(user, action = 'esta operação') {
  const companyId = resolveCompanyId(user);
  if (companyId) return companyId;
  if (isGlobalAdmin(user)) return null;
  throw tenantError(
    `Usuário sem empresa vinculada: ${action} exige contexto de empresa. ` +
    'Solicite a um administrador o vínculo do usuário a uma empresa.',
  );
}

/**
 * Usuario vinculado: sempre propria empresa, ignorando id de outra empresa.
 * Administrador sem vinculo: somente empresa explicitamente solicitada,
 * ou null para endpoints administrativos que suportem visao consolidada.
 */
function resolveTenantScope(user, requestedCompanyId = null, action = 'esta operação') {
  const ownCompanyId = resolveCompanyId(user);
  if (ownCompanyId) return ownCompanyId;

  if (isGlobalAdmin(user)) {
    const requested = toPositiveInt(requestedCompanyId);
    if (requested) return requested;
    return null;
  }

  throw tenantError(`Usuário sem empresa vinculada: ${action} exige contexto de empresa.`);
}

function requireTenantScope(user, requestedCompanyId = null, action = 'esta operação') {
  const scope = resolveTenantScope(user, requestedCompanyId, action);
  if (scope) return scope;
  if (isGlobalAdmin(user)) {
    throw tenantError(`Informe company_id explicitamente para ${action} (admin global sem empresa vinculada).`);
  }
  throw tenantError(`Usuário sem empresa vinculada: ${action} exige contexto de empresa.`);
}

function requireCompanyId(companyId, action = 'consultar dados') {
  const parsed = toPositiveInt(companyId);
  if (parsed) return parsed;
  throw tenantError(`Isolamento multiempresa: ${action} sem company_id é proibido.`, 403);
}

module.exports = {
  isGlobalAdmin,
  resolveCompanyId,
  requireCompany,
  requireTenantScope,
  resolveTenantScope,
  requireCompanyId,
  tenantError,
  toPositiveInt,
};
