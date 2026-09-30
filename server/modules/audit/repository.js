const db = require("../../db");
const { requireCompanyId } = require("../../utils/tenant");

/**
 * Repositório de auditoria.
 * A tabela `audit_logs` é append-only: não existe UPDATE/DELETE neste módulo.
 */
const AuditRepository = {
  async create(entry = {}) {
    const { rows } = await db.query(
      `INSERT INTO audit_logs
        (company_id, user_id, user_name, action, entity, entity_id, module,
         old_values, new_values, ip, user_agent, correlation_id, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, GETDATE())
       RETURNING id, created_at`,
      [
        entry.company_id ?? null,
        entry.user_id ?? null,
        entry.user_name ?? null,
        String(entry.action || "UNKNOWN").toUpperCase(),
        String(entry.entity || "desconhecido"),
        entry.entity_id === undefined || entry.entity_id === null
          ? null
          : String(entry.entity_id),
        entry.module ?? null,
        entry.old_values ?? null,
        entry.new_values ?? null,
        entry.ip ?? null,
        entry.user_agent ?? null,
        entry.correlation_id ?? null,
      ],
    );
    return rows[0] || null;
  },

  _buildFilters(companyId, filters = {}) {
    const scope = requireCompanyId(companyId, "listar auditoria");
    const params = [scope];
    let sqlText = " WHERE company_id = $1";

    if (filters.entity) {
      params.push(String(filters.entity));
      sqlText += ` AND entity = $${params.length}`;
    }
    if (filters.entity_id) {
      params.push(String(filters.entity_id));
      sqlText += ` AND entity_id = $${params.length}`;
    }
    if (filters.action) {
      params.push(String(filters.action).toUpperCase());
      sqlText += ` AND action = $${params.length}`;
    }
    if (filters.module) {
      params.push(String(filters.module));
      sqlText += ` AND module = $${params.length}`;
    }
    if (filters.user_id) {
      params.push(Number(filters.user_id));
      sqlText += ` AND user_id = $${params.length}`;
    }
    if (filters.from) {
      params.push(String(filters.from));
      sqlText += ` AND created_at >= CONVERT(DATETIME, $${params.length})`;
    }
    if (filters.to) {
      params.push(String(filters.to));
      sqlText += ` AND created_at <= DATEADD(day, 1, CONVERT(DATETIME, $${params.length}))`;
    }
    if (filters.search) {
      params.push(`%${String(filters.search).trim()}%`);
      sqlText += ` AND (entity LIKE $${params.length} OR user_name LIKE $${params.length} OR new_values LIKE $${params.length})`;
    }

    return { sqlText, params };
  },

  async list(companyId, filters = {}) {
    const limit = Math.min(Math.max(Number.parseInt(filters.limit, 10) || 50, 1), 200);
    const page = Math.max(Number.parseInt(filters.page, 10) || 1, 1);
    const offset = (page - 1) * limit;
    const { sqlText, params } = this._buildFilters(companyId, filters);

    const queryParams = [...params, offset, limit];
    const { rows } = await db.query(
      `SELECT id, company_id, user_id, user_name, action, entity, entity_id,
              module, old_values, new_values, ip, user_agent, correlation_id, created_at
       FROM audit_logs${sqlText}
       ORDER BY created_at DESC, id DESC
       OFFSET $${params.length + 1} ROWS FETCH NEXT $${params.length + 2} ROWS ONLY`,
      queryParams,
    );
    return rows;
  },

  async count(companyId, filters = {}) {
    const { sqlText, params } = this._buildFilters(companyId, filters);
    const { rows } = await db.query(
      `SELECT COUNT(1) AS total FROM audit_logs${sqlText}`,
      params,
    );
    return Number.parseInt(rows[0]?.total ?? 0, 10) || 0;
  },

  async findById(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar registro de auditoria");
    const { rows } = await db.query(
      "SELECT * FROM audit_logs WHERE id = $1 AND company_id = $2",
      [id, scope],
    );
    return rows[0] || null;
  },

  async timeline(entity, entityId, companyId, limit = 50) {
    const scope = requireCompanyId(companyId, "consultar histórico do registro");
    const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 50, 1), 200);
    const { rows } = await db.query(
      `SELECT id, user_id, user_name, action, entity, entity_id, module,
              old_values, new_values, created_at
       FROM audit_logs
       WHERE company_id = $1 AND entity = $2 AND entity_id = $3
       ORDER BY created_at DESC, id DESC
       OFFSET 0 ROWS FETCH NEXT ${safeLimit} ROWS ONLY`,
      [scope, String(entity), String(entityId)],
    );
    return rows;
  },

  async summary(companyId) {
    const scope = requireCompanyId(companyId, "resumir auditoria");
    const { rows } = await db.query(
      `SELECT action, entity, COUNT(1) AS total, MAX(created_at) AS last_at
       FROM audit_logs
       WHERE company_id = $1 AND created_at >= DATEADD(day, -30, GETDATE())
       GROUP BY action, entity
       ORDER BY total DESC`,
      [scope],
    );
    return rows;
  },
};

module.exports = AuditRepository;
