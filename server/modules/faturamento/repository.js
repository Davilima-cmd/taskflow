const db = require("../../db");
const { requireCompanyId } = require("../../utils/tenant");

const FaturamentoRepository = {
  async list(companyId, filters = {}) {
    const scope = requireCompanyId(companyId, "listar faturamentos");
    const params = [scope];
    let sqlText = "SELECT * FROM faturamentos WHERE deleted_at IS NULL AND company_id = $1";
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
    const scope = requireCompanyId(companyId, "consultar faturamento");
    const { rows } = await db.query(
      "SELECT * FROM faturamentos WHERE id = $1 AND deleted_at IS NULL AND company_id = $2",
      [id, scope],
    );
    return rows[0] || null;
  },

  async create(data) {
    const companyId = requireCompanyId(data.company_id, "criar faturamento");
    const { rows } = await db.query(
      `INSERT INTO faturamentos (company_id, cliente, documento, valor_total, status, vencimento, observacoes, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,GETDATE(),GETDATE()) RETURNING *`,
      [
        companyId,
        data.cliente,
        data.documento ?? null,
        Number(data.valor_total || 0),
        String(data.status || "PENDENTE").trim().toUpperCase(),
        data.vencimento || null,
        data.observacoes ?? null,
      ],
    );
    return rows[0];
  },

  async update(id, companyId, data) {
    const scope = requireCompanyId(companyId, "atualizar faturamento");
    const fields = ["cliente", "documento", "valor_total", "status", "vencimento", "observacoes"];
    const sets = [];
    const params = [];

    fields.forEach((field) => {
      if (data[field] !== undefined) {
        params.push(data[field]);
        sets.push(`${field} = $${params.length}`);
      }
    });

    if (!sets.length) return this.findById(id, scope);
    params.push(id, scope);
    let sqlText = `UPDATE faturamentos SET ${sets.join(", ")}, updated_at = GETDATE() WHERE id = $${params.length - 1} AND company_id = $${params.length}`;
    await db.query(sqlText, params);
    return this.findById(id, scope);
  },

  async softDelete(id, companyId) {
    const scope = requireCompanyId(companyId, "remover faturamento");
    const { rowCount } = await db.query(
      "UPDATE faturamentos SET deleted_at = GETDATE() WHERE id = $1 AND deleted_at IS NULL AND company_id = $2",
      [id, scope],
    );
    return rowCount > 0;
  },

  async summary(companyId) {
    const scope = requireCompanyId(companyId, "resumo de faturamento");
    const params = [scope];
    let sqlText = `SELECT
      COALESCE(SUM(CASE WHEN status = 'PENDENTE' THEN valor_total ELSE 0 END), 0) AS pendente,
      COALESCE(SUM(CASE WHEN status = 'PAGO' THEN valor_total ELSE 0 END), 0) AS pago,
      COALESCE(SUM(CASE WHEN status = 'ATRASADO' THEN valor_total ELSE 0 END), 0) AS atrasado,
      COALESCE(SUM(valor_total), 0) AS total
      FROM faturamentos WHERE deleted_at IS NULL AND company_id = $1`;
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
