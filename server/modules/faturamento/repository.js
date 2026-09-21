const db = require("../../db");

const FaturamentoRepository = {
  async list(companyId, filters = {}) {
    const params = [];
    let sqlText = "SELECT * FROM faturamentos WHERE deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $1";
    }
    if (filters.status) {
      params.push(String(filters.status).trim().toUpperCase());
      sqlText += ` AND status = $${params.length}`;
    }
    if (filters.cliente) {
      params.push(`%${String(filters.cliente).trim()}%`);
      sqlText += ` AND cliente LIKE $${params.length}`;
    }
    sqlText += " ORDER BY vencimento DESC, created_at DESC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async findById(id, companyId) {
    const params = [id];
    let sqlText =
      "SELECT * FROM faturamentos WHERE id = $1 AND deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $2";
    }
    const { rows } = await db.query(sqlText, params);
    return rows[0] || null;
  },

  async create(data) {
    const { rows } = await db.query(
      `INSERT INTO faturamentos (company_id, cliente, documento, valor_total, status, vencimento, observacoes, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,GETDATE(),GETDATE()) RETURNING *`,
      [
        data.company_id ?? null,
        data.cliente,
        data.documento ?? null,
        Number(data.valor_total || 0),
        String(data.status || "PENDENTE")
          .trim()
          .toUpperCase(),
        data.vencimento || null,
        data.observacoes ?? null,
      ],
    );
    return rows[0];
  },

  async update(id, companyId, data) {
    const fields = [
      "cliente",
      "documento",
      "valor_total",
      "status",
      "vencimento",
      "observacoes",
    ];
    const sets = [];
    const params = [];

    fields.forEach((field) => {
      if (data[field] !== undefined) {
        params.push(data[field]);
        sets.push(`${field} = $${params.length}`);
      }
    });

    if (!sets.length) return this.findById(id, companyId);
    params.push(id);
    let sqlText = `UPDATE faturamentos SET ${sets.join(", ")}, updated_at = GETDATE() WHERE id = $${params.length}`;
    if (companyId) {
      params.push(companyId);
      sqlText += ` AND company_id = $${params.length}`;
    }
    await db.query(sqlText, params);
    return this.findById(id, companyId);
  },

  async softDelete(id, companyId) {
    const params = [id];
    let sqlText =
      "UPDATE faturamentos SET deleted_at = GETDATE() WHERE id = $1 AND deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $2";
    }
    const { rowCount } = await db.query(sqlText, params);
    return rowCount > 0;
  },

  async summary(companyId) {
    const params = [];
    let sqlText = `SELECT
      COALESCE(SUM(CASE WHEN status = 'PENDENTE' THEN valor_total ELSE 0 END), 0) AS pendente,
      COALESCE(SUM(CASE WHEN status = 'PAGO' THEN valor_total ELSE 0 END), 0) AS pago,
      COALESCE(SUM(CASE WHEN status = 'ATRASADO' THEN valor_total ELSE 0 END), 0) AS atrasado,
      COALESCE(SUM(valor_total), 0) AS total
      FROM faturamentos WHERE deleted_at IS NULL`;
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $1";
    }
    const { rows } = await db.query(sqlText, params);
    const summary = rows[0] || {};
    return {
      total: Number(summary.total || 0),
      pendente: Number(summary.pendente || 0),
      pago: Number(summary.pago || 0),
      atrasado: Number(summary.atrasado || 0),
      em_aberto: Number(summary.pendente || 0) + Number(summary.atrasado || 0),
    };
  },
};

module.exports = FaturamentoRepository;
