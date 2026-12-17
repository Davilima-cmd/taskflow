/**
 * Helpers de contexto multiempresa (multi-tenant).
 *
 * Regra do projeto: nenhuma leitura/escrita de dado de tenant pode rodar sem
 * `company_id`. O padrão aqui é "fail-closed": sem contexto de empresa a
 * operação é negada, nunca executada "sem filtro".
 *
 * Exceção explícita: usuário ADMIN global (operador da plataforma). Ele pode
 * agir sobre uma empresa específica informando `company_id` de forma explícita
 * (`resolveTenantScope`), mas nunca ganha acesso "a todos os tenants" por
 * omissão de filtro em consultas de negócio.
 */

function toPositiveInt(value) {
  // parseInt('12abc') e parseInt('12.5') converteriam ambos para 12.
  // Não permitir IDs truncados, negativos, fracionários ou inseguros.
  if (typeof value !== "string" && typeof value !== "number") return null;
  const raw = String(value).trim();
  if (!/^[0-9]+$/.test(raw)) return null;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function isGlobalAdmin(user) {
  if (!user) return false;
  if (user.is_admin === true) return true;
  return String(user.role || "").toUpperCase() === "ADMIN";
}

/** company_id do token/sessão (sempre número positivo ou null). */
function resolveCompanyId(user) {
  if (!user) return null;
  return toPositiveInt(user.company_id ?? user.tenant_id);
}

/** Erro HTTP padronizado para falhas de contexto/isolamento. */
function tenantError(message, statusCode = 403) {
  return Object.assign(new Error(message), { statusCode });
}

/**
 * Garante que existe contexto de empresa para operar.
 * Lança 403 quando o usuário não é admin global e não possui empresa vinculada.
 */
function requireCompany(user, action = "esta operação") {
  const companyId = resolveCompanyId(user);
  if (companyId) return companyId;
  if (isGlobalAdmin(user)) return null;
  throw tenantError(
    `Usuário sem empresa vinculada: ${action} exige contexto de empresa. ` +
      "Solicite a um administrador o vínculo do usuário a uma empresa.",
  );
}

/**
 * Resolve o escopo de tenant de uma requisição.
 * - Usuário com empresa: sempre a própria empresa (nunca aceita company_id externo).
 * - Admin global: só opera com `company_id` explícito (query/body) ou com sua própria empresa.
 */
function resolveTenantScope(user, requestedCompanyId = null, action = "esta operação") {
  const ownCompanyId = resolveCompanyId(user);
  if (ownCompanyId) return ownCompanyId;

  if (isGlobalAdmin(user)) {
    const requested = toPositiveInt(requestedCompanyId);
    if (requested) return requested;
    return null; // admin global sem empresa: visão consolidada apenas em endpoints de admin
  }

  throw tenantError(
    `Usuário sem empresa vinculada: ${action} exige contexto de empresa.`,
  );
}

/**
 * Garante `company_id` em rotas de negócio: quando o usuário não é admin global
 * e não há empresa, a requisição é negada antes de qualquer consulta.
 */
function requireTenantScope(user, requestedCompanyId = null, action = "esta operação") {
  const scope = resolveTenantScope(user, requestedCompanyId, action);
  if (scope) return scope;
  if (isGlobalAdmin(user)) {
    throw tenantError(
      `Informe company_id explicitamente para ${action} (admin global sem empresa vinculada).`,
    );
  }
  throw tenantError(`Usuário sem empresa vinculada: ${action} exige contexto de empresa.`);
}

/**
 * Guarda usada nas camadas de repository/service: falha fechada quando o
 * company_id chegou nulo (evita o padrão antigo `if (companyId) { filtra }`,
 * que devolvia dados de TODOS os tenants quando o filtro era omitido).
 */
function requireCompanyId(companyId, action = "consultar dados") {
  const parsed = toPositiveInt(companyId);
  if (parsed) return parsed;
  throw tenantError(
    `Isolamento multiempresa: ${action} sem company_id é proibido.`,
    403,
  );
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
