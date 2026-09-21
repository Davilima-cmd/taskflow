const db = require("../../db");

const ComprasRepository = {
  async list(companyId, filters = {}) {
    const params = [];
    let sqlText = "SELECT * FROM compras WHERE deleted_at IS NULL";

    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $1";
    }

    if (filters.status) {
      params.push(String(filters.status).trim().toUpperCase());
      sqlText += ` AND status = $${params.length}`;
    }

    if (filters.fornecedor_id) {
      params.push(Number(filters.fornecedor_id));
      sqlText += ` AND fornecedor_id = $${params.length}`;
    }

    sqlText += " ORDER BY data_pedido DESC, created_at DESC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async findById(id, companyId) {
    const params = [id];
    let sqlText = "SELECT * FROM compras WHERE id = $1 AND deleted_at IS NULL";

    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $2";
    }

    const { rows } = await db.query(sqlText, params);
    return rows[0] || null;
  },

  async create(data) {
    const { rows } = await db.query(
      `INSERT INTO compras (
        company_id, fornecedor_id, numero, valor_total, status, data_pedido,
        data_recebimento, observacoes, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, GETDATE(), GETDATE()) RETURNING *`,
      [
        data.company_id ?? null,
        data.fornecedor_id ?? null,
        data.numero ?? null,
        Number(data.valor_total || 0),
        String(data.status || "PENDENTE")
          .trim()
          .toUpperCase(),
        data.data_pedido || null,
        data.data_recebimento || null,
        data.observacoes ?? null,
      ],
    );

    return rows[0];
  },

  async update(id, companyId, data) {
    const fields = [
      "fornecedor_id",
      "numero",
      "valor_total",
      "status",
      "data_pedido",
      "data_recebimento",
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
    let sqlText = `UPDATE compras SET ${sets.join(", ")}, updated_at = GETDATE() WHERE id = $${params.length}`;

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
      "UPDATE compras SET deleted_at = GETDATE(), updated_at = GETDATE() WHERE id = $1 AND deleted_at IS NULL";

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
      COALESCE(SUM(valor_total), 0) AS total,
      COALESCE(SUM(CASE WHEN status = 'PENDENTE' THEN valor_total ELSE 0 END), 0) AS pendente,
      COALESCE(SUM(CASE WHEN status = 'RECEBIDO' THEN valor_total ELSE 0 END), 0) AS recebido,
      COALESCE(SUM(CASE WHEN status = 'ATRASADO' THEN valor_total ELSE 0 END), 0) AS atrasado
      FROM compras WHERE deleted_at IS NULL`;

    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $1";
    }

    const { rows } = await db.query(sqlText, params);
    const summary = rows[0] || {};

    return {
      total: Number(summary.total || 0),
      pendente: Number(summary.pendente || 0),
      recebido: Number(summary.recebido || 0),
      atrasado: Number(summary.atrasado || 0),
      em_aberto: Number(summary.pendente || 0) + Number(summary.atrasado || 0),
    };
  },
};

module.exports = ComprasRepository;
