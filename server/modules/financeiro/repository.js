const db = require("../../db");
const { requireCompanyId } = require("../../utils/tenant");

// ?????????????????????????????????????????????????????????????????????????
// ?? MODULO FINANCEIRO ? Contas a pagar/receber (sempre por empresa)
// Isolamento: fail-closed. Nenhuma leitura/escrita sem company_id.
// ?????????????????????????????????????????????????????????????????????????
const FinanceiroRepository = {
  async list({ companyId, kind, status, limit = 500, from = null, to = null }) {
    const scope = requireCompanyId(companyId, "listar lancamentos financeiros");
    const params = [scope];
    let sqlText =
      "SELECT * FROM financial_records WHERE deleted_at IS NULL AND company_id = $1";
    if (kind) {
      params.push(kind);
      sqlText += ` AND type = $${params.length}`;
    }
    if (status) {
      params.push(status);
      sqlText += ` AND status = $${params.length}`;
    }
    if (from) {
      params.push(from);
      sqlText += ` AND due_date >= $${params.length}`;
    }
    if (to) {
      params.push(to);
      sqlText += ` AND due_date <= $${params.length}`;
    }
    sqlText += ` ORDER BY created_at DESC LIMIT ${Math.min(Math.max(parseInt(limit, 10) || 500, 1), 2000)}`;
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async find(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar lancamento financeiro");
    const { rows } = await db.query(
      "SELECT * FROM financial_records WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL",
      [id, scope],
    );
    return rows[0] || null;
  },

  async findByReference(referenceType, referenceId, companyId) {
    const scope = requireCompanyId(companyId, "consultar titulo por origem");
    const { rows } = await db.query(
      "SELECT * FROM financial_records WHERE reference_type = $1 AND reference_id = $2 AND company_id = $3 AND deleted_at IS NULL",
      [referenceType, referenceId, scope],
    );
    return rows[0] || null;
  },

  async create(data) {
    const scope = requireCompanyId(data.company_id, "criar lancamento financeiro");
    const { rows } = await db.query(
      `INSERT INTO financial_records (
        type, amount, status, description, payment_method, task_id,
        due_date, category, reference_type, reference_id, paid_at, company_id
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
      RETURNING *`,
      [
        data.type,
        data.amount,
        data.status,
        data.description,
        data.payment_method,
        data.task_id,
        data.due_date,
        data.category,
        data.reference_type,
        data.reference_id,
        data.paid_at,
        scope,
      ],
    );
    return rows[0];
  },

  async update(id, data) {
    const scope = requireCompanyId(data.company_id, "atualizar lancamento financeiro");
    const fields = [
      "type",
      "amount",
      "status",
      "description",
      "payment_method",
      "task_id",
      "due_date",
      "category",
      "reference_type",
      "reference_id",
      "paid_at",
    ];
    const sets = [];
    const params = [];
    fields.forEach((field) => {
      if (data[field] !== undefined) {
        params.push(data[field]);
        sets.push(`${field} = $${params.length}`);
      }
    });
    if (!sets.length) return this.find(id, scope);
    params.push(id, scope);
    const { rows } = await db.query(
      `UPDATE financial_records SET ${sets.join(", ")}, updated_at = GETDATE()
        WHERE id = $${params.length - 1} AND company_id = $${params.length}`,
      params,
    );
    return rows.length ? rows[0] : this.find(id, scope);
  },

  async softDelete(id, companyId) {
    const scope = requireCompanyId(companyId, "remover lancamento financeiro");
    const { rowCount } = await db.query(
      "UPDATE financial_records SET deleted_at = GETDATE() WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL",
      [id, scope],
    );
    return rowCount > 0;
  },

  async summary({ companyId }) {
    const scope = requireCompanyId(companyId, "resumir financeiro");
    const { rows } = await db.query(
      `SELECT
        COALESCE(SUM(CASE WHEN type = 'RECEITA' THEN amount ELSE 0 END), 0) AS total_receivable,
        COALESCE(SUM(CASE WHEN type = 'DESPESA' THEN amount ELSE 0 END), 0) AS total_payable,
        COALESCE(SUM(CASE WHEN type = 'RECEITA' AND COALESCE(status,'') = 'PENDENTE' THEN amount ELSE 0 END), 0) AS receivable_pending,
        COALESCE(SUM(CASE WHEN type = 'DESPESA' AND COALESCE(status,'') = 'PENDENTE' THEN amount ELSE 0 END), 0) AS payable_pending,
        COALESCE(SUM(CASE WHEN status = 'ATRASADO' THEN amount ELSE 0 END), 0) AS overdue,
        COUNT(id) AS total
      FROM financial_records
      WHERE deleted_at IS NULL AND company_id = $1`,
      [scope],
    );
    const s = rows[0] || {};
    return {
      totalReceivable: parseFloat(s.total_receivable || 0),
      totalPayable: parseFloat(s.total_payable || 0),
      receivablePending: parseFloat(s.receivable_pending || 0),
      payablePending: parseFloat(s.payable_pending || 0),
      overdue: parseFloat(s.overdue || 0),
      count: parseInt(s.total || 0, 10),
      balance:
        parseFloat(s.total_receivable || 0) - parseFloat(s.total_payable || 0),
    };
  },
};

module.exports = FinanceiroRepository;
