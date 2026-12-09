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

  /**
   * Registra o recebimento (baixa) de um título a receber e marca o
   * título como PAGO — na mesma transação. É o único caminho que cria
   * PAGO: sem linha em `recebimentos`, não há baixa.
   *
   * - Só aceita títulos RECEITA; DESPESA não tem baixa por aqui.
   * - Baixa total: o recebimento vale o valor do título. Pagamento
   *   parcial não existe neste lote.
   * - Idempotente: um título só tem um recebimento. Se já existe,
   *   devolve o existente (e reconcilia o status do título, caso uma
   *   baixa anterior tenha gravado o recebimento mas não o título).
   */
  async registrarRecebimento({
    financialRecordId,
    companyId,
    forma_pagamento = "",
    origem = "manual",
    observacao = null,
  }) {
    const scope = requireCompanyId(companyId, "registrar recebimento");
    return db.transaction(async ({ query }) => {
      const { rows } = await query(
        "SELECT * FROM financial_records WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL",
        [financialRecordId, scope],
      );
      const titulo = rows[0] || null;
      if (!titulo) {
        throw Object.assign(new Error("Lançamento não encontrado."), {
          statusCode: 404,
        });
      }
      if (titulo.type !== "RECEITA") {
        throw Object.assign(
          new Error("Somente títulos a receber podem ter baixa."),
          { statusCode: 400 },
        );
      }

      const existing = await query(
        "SELECT * FROM recebimentos WHERE financial_record_id = $1 AND company_id = $2 ORDER BY id DESC",
        [financialRecordId, scope],
      );
      if (existing.rows.length) {
        let tituloAtual = titulo;
        if (titulo.status !== "PAGO") {
          await query(
            "UPDATE financial_records SET status = $1, paid_at = $2, updated_at = GETDATE() WHERE id = $3 AND company_id = $4",
            ["PAGO", titulo.paid_at || new Date(), financialRecordId, scope],
          );
          const after = await query(
            "SELECT * FROM financial_records WHERE id = $1 AND company_id = $2",
            [financialRecordId, scope],
          );
          tituloAtual = after.rows[0] || titulo;
        }
        return { recebimento: existing.rows[0], titulo: tituloAtual };
      }

      const { rows: inserted } = await query(
        `INSERT INTO recebimentos (
          financial_record_id, company_id, valor, forma_pagamento,
          origem, observacao, recebido_em
        ) VALUES ($1,$2,$3,$4,$5,$6,$7)
        RETURNING *`,
        [
          financialRecordId,
          scope,
          titulo.amount,
          forma_pagamento || titulo.payment_method || "",
          origem,
          observacao,
          new Date(),
        ],
      );

      await query(
        "UPDATE financial_records SET status = $1, paid_at = $2, updated_at = GETDATE() WHERE id = $3 AND company_id = $4",
        ["PAGO", new Date(), financialRecordId, scope],
      );
      const { rows: after } = await query(
        "SELECT * FROM financial_records WHERE id = $1 AND company_id = $2",
        [financialRecordId, scope],
      );

      return { recebimento: inserted[0], titulo: after.rows[0] || titulo };
    });
  },

  /**
   * Registra o pagamento (baixa) de um título a pagar e marca o título
   * como PAGO — na mesma transação. Espelho de registrarRecebimento
   * (migration 008): é o único caminho que cria PAGO para DESPESA.
   *
   * - Só aceita títulos DESPESA; RECEITA não tem baixa por aqui.
   * - Baixa total: o pagamento vale o valor do título. Pagamento
   *   parcial não existe neste lote.
   * - Idempotente: um título só tem um pagamento. Se já existe,
   *   devolve o existente (e reconcilia o status do título).
   */
  async registrarPagamento({
    financialRecordId,
    companyId,
    forma_pagamento = "",
    origem = "manual",
    observacao = null,
  }) {
    const scope = requireCompanyId(companyId, "registrar pagamento");
    return db.transaction(async ({ query }) => {
      const { rows } = await query(
        "SELECT * FROM financial_records WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL",
        [financialRecordId, scope],
      );
      const titulo = rows[0] || null;
      if (!titulo) {
        throw Object.assign(new Error("Lançamento não encontrado."), {
          statusCode: 404,
        });
      }
      if (titulo.type !== "DESPESA") {
        throw Object.assign(
          new Error("Somente títulos a pagar podem ter baixa por aqui."),
          { statusCode: 400 },
        );
      }

      const existing = await query(
        "SELECT * FROM pagamentos WHERE financial_record_id = $1 AND company_id = $2 ORDER BY id DESC",
        [financialRecordId, scope],
      );
      if (existing.rows.length) {
        let tituloAtual = titulo;
        if (titulo.status !== "PAGO") {
          await query(
            "UPDATE financial_records SET status = $1, paid_at = $2, updated_at = GETDATE() WHERE id = $3 AND company_id = $4",
            ["PAGO", titulo.paid_at || new Date(), financialRecordId, scope],
          );
          const after = await query(
            "SELECT * FROM financial_records WHERE id = $1 AND company_id = $2",
            [financialRecordId, scope],
          );
          tituloAtual = after.rows[0] || titulo;
        }
        return { pagamento: existing.rows[0], titulo: tituloAtual };
      }

      const { rows: inserted } = await query(
        `INSERT INTO pagamentos (
          financial_record_id, company_id, valor, forma_pagamento,
          origem, observacao, pago_em
        ) VALUES ($1,$2,$3,$4,$5,$6,$7)
        RETURNING *`,
        [
          financialRecordId,
          scope,
          titulo.amount,
          forma_pagamento || titulo.payment_method || "",
          origem,
          observacao,
          new Date(),
        ],
      );

      await query(
        "UPDATE financial_records SET status = $1, paid_at = $2, updated_at = GETDATE() WHERE id = $3 AND company_id = $4",
        ["PAGO", new Date(), financialRecordId, scope],
      );
      const { rows: after } = await query(
        "SELECT * FROM financial_records WHERE id = $1 AND company_id = $2",
        [financialRecordId, scope],
      );

      return { pagamento: inserted[0], titulo: after.rows[0] || titulo };
    });
  },

  /** Recebimentos (baixas de RECEITA) no período — base do relatório de caixa. */
  async listRecebimentos({ companyId, from = null, to = null, limit = 2000 }) {
    const scope = requireCompanyId(companyId, "listar recebimentos");
    const params = [scope];
    let sqlText = "SELECT * FROM recebimentos WHERE company_id = $1";
    if (from) {
      params.push(from);
      sqlText += ` AND recebido_em >= $${params.length}`;
    }
    if (to) {
      params.push(to);
      sqlText += ` AND recebido_em <= $${params.length}`;
    }
    sqlText += ` ORDER BY recebido_em DESC LIMIT ${Math.min(Math.max(parseInt(limit, 10) || 2000, 1), 5000)}`;
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  /** Pagamentos (baixas de DESPESA) no período — base do relatório de caixa. */
  async listPagamentos({ companyId, from = null, to = null, limit = 2000 }) {
    const scope = requireCompanyId(companyId, "listar pagamentos");
    const params = [scope];
    let sqlText = "SELECT * FROM pagamentos WHERE company_id = $1";
    if (from) {
      params.push(from);
      sqlText += ` AND pago_em >= $${params.length}`;
    }
    if (to) {
      params.push(to);
      sqlText += ` AND pago_em <= $${params.length}`;
    }
    sqlText += ` ORDER BY pago_em DESC LIMIT ${Math.min(Math.max(parseInt(limit, 10) || 2000, 1), 5000)}`;
    const { rows } = await db.query(sqlText, params);
    return rows;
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
