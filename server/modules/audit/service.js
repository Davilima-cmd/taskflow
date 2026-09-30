const AuditRepository = require("./repository");
const {
  resolveCompanyId,
  requireTenantScope,
} = require("../../utils/tenant");

const SENSITIVE_KEYS = new Set([
  "password",
  "password_hash",
  "current_password",
  "new_password",
  "token",
  "access_token",
  "refresh_token",
  "authorization",
  "jwt",
  "secret",
]);

const MAX_JSON_LENGTH = 4000;

function toNumberOrNull(value) {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) ? parsed : null;
}

/** Serializa um objeto para JSON, removendo segredos e limitando o tamanho. */
function sanitize(values) {
  if (values === undefined || values === null) return null;
  if (typeof values !== "object") return String(values).slice(0, MAX_JSON_LENGTH);
  const clone = {};
  Object.entries(values).forEach(([key, value]) => {
    if (SENSITIVE_KEYS.has(String(key).toLowerCase())) {
      clone[key] = "[REDACTED]";
      return;
    }
    if (value instanceof Date) {
      clone[key] = value.toISOString();
      return;
    }
    clone[key] = value;
  });
  try {
    return JSON.stringify(clone).slice(0, MAX_JSON_LENGTH);
  } catch (_) {
    return "[nao-serializavel]";
  }
}

/** Campos que mudaram entre dois estados (para old_values/new_values). */
function diff(before = {}, after = {}) {
  const changedBefore = {};
  const changedAfter = {};
  Object.keys(after).forEach((key) => {
    const previous = before ? before[key] : undefined;
    const next = after[key];
    if (SENSITIVE_KEYS.has(String(key).toLowerCase())) return;
    const same =
      previous instanceof Date && next instanceof Date
        ? previous.getTime() === next.getTime()
        : previous === next;
    if (!same && next !== undefined) {
      changedBefore[key] = previous ?? null;
      changedAfter[key] = next;
    }
  });
  return {
    old_values: Object.keys(changedBefore).length ? changedBefore : null,
    new_values: Object.keys(changedAfter).length ? changedAfter : null,
  };
}

function actorFromRequest(req) {
  const user = (req && req.user) || null;
  const forwarded = req && req.headers ? req.headers["x-forwarded-for"] : null;
  const ip = (forwarded ? String(forwarded).split(",")[0].trim() : null) ||
    (req && (req.ip || req.socket?.remoteAddress)) || null;
  return {
    company_id: user ? resolveCompanyId(user) : null,
    user_id: user ? toNumberOrNull(user.id) : null,
    user_name: user ? user.name || user.email || null : null,
    ip: ip ? String(ip).slice(0, 64) : null,
    user_agent: req && req.headers && req.headers["user-agent"]
      ? String(req.headers["user-agent"]).slice(0, 400)
      : null,
    correlation_id: req && req.correlationId ? req.correlationId : null,
  };
}

const AuditService = {
  sanitize,
  diff,
  actorFromRequest,

  /**
   * Registra um evento de auditoria.
   * Nunca lança erro para o chamador: auditoria não pode derrubar a operação
   * de negócio (falha é reportada apenas no log do servidor).
   */
  async record(entry = {}) {
    try {
      return await AuditRepository.create({
        ...entry,
        old_values: sanitize(entry.old_values),
        new_values: sanitize(entry.new_values),
      });
    } catch (error) {
      console.error("[audit.record]", error.message);
      return null;
    }
  },

  async recordFromRequest(req, { action, entity, entity_id, module, old_values, new_values } = {}) {
    const actor = actorFromRequest(req);
    return this.record({
      ...actor,
      action,
      entity,
      entity_id,
      module,
      old_values,
      new_values,
    });
  },

  async list(user, filters = {}) {
    const companyId = requireTenantScope(
      user,
      filters.company_id,
      "consultar a auditoria",
    );
    const effectiveFilters = { ...filters, company_id: undefined };
    const [data, total] = await Promise.all([
      AuditRepository.list(companyId, effectiveFilters),
      AuditRepository.count(companyId, effectiveFilters),
    ]);
    const limit = Math.min(Math.max(Number.parseInt(filters.limit, 10) || 50, 1), 200);
    const page = Math.max(Number.parseInt(filters.page, 10) || 1, 1);
    return {
      data,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) || 0 },
    };
  },

  async getById(user, id, filters = {}) {
    const companyId = requireTenantScope(user, filters.company_id, "consultar a auditoria");
    const record = await AuditRepository.findById(id, companyId);
    if (!record) {
      throw Object.assign(new Error("Registro de auditoria não encontrado."), {
        statusCode: 404,
      });
    }
    return record;
  },

  async timeline(user, entity, entityId, filters = {}) {
    const companyId = requireTenantScope(user, filters.company_id, "consultar a auditoria");
    return AuditRepository.timeline(entity, entityId, companyId, filters.limit);
  },

  async summary(user, filters = {}) {
    const companyId = requireTenantScope(user, filters.company_id, "consultar a auditoria");
    return AuditRepository.summary(companyId);
  },
};

module.exports = {
  ...AuditService,
  sanitize,
  diff,
  actorFromRequest,
};
