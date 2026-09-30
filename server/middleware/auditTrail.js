const crypto = require("node:crypto");
const AuditService = require("../modules/audit/service");
const { resolveCompanyId, toPositiveInt } = require("../utils/tenant");

/**
 * Trilha de auditoria HTTP: registra toda requisição MUTANTE (POST/PUT/PATCH/DELETE)
 * que passou pela API, com ator, empresa, recurso e resultado.
 *
 * Complementa (não substitui) os registros de negócio feitos nos services
 * (login, mudança de permissão, baixa financeira, movimento de estoque etc.),
 * que trazem old_values/new_values detalhados.
 *
 * O middleware nunca interfere na resposta: apenas observa o `finish`.
 */

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const SKIP_PREFIXES = ["/api/auth", "/auth", "/api/public", "/api/audit"];

const ACTION_BY_SUFFIX = [
  [/\/cancel(ar)?$/, "CANCEL"],
  [/\/mark-paid$|\/pay$|\/baixa$/, "SETTLE"],
  [/\/approve$|\/aprovar$|\/validate$/, "APPROVE"],
  [/\/reject$|\/rejeitar$/, "REJECT"],
  [/\/move$|\/mover$/, "MOVE"],
  [/\/login$/, "LOGIN"],
  [/\/logout$/, "LOGOUT"],
];

const ACTION_BY_METHOD = {
  POST: "CREATE",
  PUT: "UPDATE",
  PATCH: "UPDATE",
  DELETE: "DELETE",
};

function resolveAction(method, path) {
  const normalized = String(path || "").replace(/\/+$/, "").toLowerCase();
  for (const [pattern, action] of ACTION_BY_SUFFIX) {
    if (pattern.test(normalized)) return action;
  }
  return ACTION_BY_METHOD[method] || "UNKNOWN";
}

/** /api/estoque/produtos/12 -> { module: 'estoque', entity: 'produtos', entity_id: '12' } */
function describeResource(path) {
  const segments = String(path || "")
    .split("?")[0]
    .split("/")
    .filter(Boolean);
  const apiIndex = segments.findIndex((segment) => segment.toLowerCase() === "api");
  const rest = apiIndex >= 0 ? segments.slice(apiIndex + 1) : segments;
  const module = rest[0] || "desconhecido";
  const entity = rest[1] || module;
  const idCandidate = rest[2];
  const entityId = idCandidate && /^\d+$/.test(idCandidate) ? idCandidate : null;
  return { module, entity, entity_id: entityId };
}

function shouldSkip(requestPath) {
  const normalized = String(requestPath || "");
  return SKIP_PREFIXES.some(
    (prefix) =>
      normalized === prefix || normalized.startsWith(`${prefix}/`),
  );
}

function auditTrail(req, res, next) {
  if (String(process.env.AUDIT_HTTP_TRAIL || "true").toLowerCase() === "false") {
    return next();
  }
  if (!MUTATING_METHODS.has(String(req.method || "").toUpperCase())) {
    return next();
  }

  const requestPath = req.originalUrl || req.url || req.path || "/";
  if (shouldSkip(requestPath)) {
    return next();
  }

  if (!req.correlationId) {
    req.correlationId = crypto.randomUUID();
  }

  res.on("finish", () => {
    try {
      const user = req.user || null;
      const companyId =
        resolveCompanyId(user) ?? toPositiveInt(req.body && req.body.company_id);
      const { module, entity, entity_id } = describeResource(requestPath);

      AuditService.record({
        company_id: companyId,
        user_id: user && user.id ? Number(user.id) : null,
        user_name: user ? user.name || user.email || null : null,
        action: resolveAction(req.method, requestPath),
        entity,
        entity_id,
        module,
        ip:
          (req.headers && req.headers["x-forwarded-for"]
            ? String(req.headers["x-forwarded-for"]).split(",")[0].trim()
            : null) ||
          req.ip ||
          null,
        user_agent: req.headers ? req.headers["user-agent"] : null,
        correlation_id: req.correlationId,
        new_values: {
          method: req.method,
          path: requestPath,
          status_code: res.statusCode,
          body: req.body && typeof req.body === "object" ? req.body : null,
        },
      });
    } catch (error) {
      console.error("[auditTrail]", error.message);
    }
  });

  return next();
}

module.exports = auditTrail;
module.exports.auditTrail = auditTrail;
module.exports.describeResource = describeResource;
module.exports.resolveAction = resolveAction;
