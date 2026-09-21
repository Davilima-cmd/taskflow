const FinanceiroRepository = require("./repository");

function normalizeFinanceiroPayload(payload = {}) {
  const amount = Number(payload.amount ?? payload.valor ?? payload.total ?? 0);
  const type = String(payload.type || "RECEITA").trim().toUpperCase();

  return {
    type: ["RECEITA", "DESPESA"].includes(type) ? type : "RECEITA",
    amount: Number.isFinite(amount) ? amount : 0,
    status: String(payload.status || "PENDENTE").trim().toUpperCase() || "PENDENTE",
    description: payload.description
      ? String(payload.description).trim()
      : String(payload.descricao || "").trim(),
    payment_method: payload.payment_method
      ? String(payload.payment_method).trim()
      : String(payload.forma_pagamento || "").trim(),
    category: payload.category
      ? String(payload.category).trim()
      : String(payload.categoria || "").trim(),
    due_date: payload.due_date || payload.vencimento || null,
    reference_type: payload.reference_type || null,
    reference_id: payload.reference_id || null,
    task_id: payload.task_id || null,
  };
}

function buildResumoFinanceiro({
  total_receivable = 0,
  total_payable = 0,
  receivable_pending = 0,
  payable_pending = 0,
  overdue = 0,
} = {}) {
  const receivable = Number(total_receivable || 0);
  const payable = Number(total_payable || 0);
  const pendingReceivable = Number(receivable_pending || 0);
  const pendingPayable = Number(payable_pending || 0);
  const overdueValue = Number(overdue || 0);

  return {
    total_receivable: receivable,
    total_payable: payable,
    receivable_pending: pendingReceivable,
    payable_pending: pendingPayable,
    overdue: overdueValue,
    balance: receivable - payable,
  };
}

const FinanceiroService = {
  async syncReceivableFromOrder(task, companyId) {
    if (!task || !task.id) return null;
    const amount = parseFloat(task.valor_total || 0) || 0;
    if (amount <= 0) return null;

    const status = resolveStatus(task);
    const existing = await FinanceiroRepository.findByReference(
      "pedido",
      task.id,
      companyId,
    );

    const cliente = task.cliente || task.customer_name || "Cliente Balcão";
    const description = `Pedido #${task.id} - ${cliente}`;

    if (existing) {
      return FinanceiroRepository.update(existing.id, {
        amount,
        status,
        description,
        payment_method: task.forma_pagamento || existing.payment_method,
        due_date: task.due_date || existing.due_date,
        paid_at: status === "PAGO" ? new Date() : null,
        company_id: companyId,
      });
    }

    return FinanceiroRepository.create({
      type: "RECEITA",
      amount,
      status,
      description,
      payment_method: task.forma_pagamento || "",
      task_id: task.id,
      due_date: task.due_date || new Date(),
      category: "Vendas",
      reference_type: "pedido",
      reference_id: task.id,
      paid_at: status === "PAGO" ? new Date() : null,
      company_id: companyId,
    });
  },

  async cancelReceivableForOrder(task, companyId) {
    if (!task || !task.id) return null;
    const existing = await FinanceiroRepository.findByReference(
      "pedido",
      task.id,
      companyId,
    );

    if (existing) {
      return FinanceiroRepository.update(existing.id, {
        status: "CANCELADO",
        company_id: companyId,
      });
    }

    return null;
  },

  async list(user, filters = {}) {
    const kind = filters.kind === "payable" ? "DESPESA" : "RECEITA";
    if (
      filters.kind &&
      filters.kind !== "receivable" &&
      filters.kind !== "payable"
    ) {
      throw Object.assign(new Error("kind inválido."), { statusCode: 400 });
    }

    const kindFilter = filters.all ? null : kind;
    return FinanceiroRepository.list({
      companyId: user.company_id || null,
      kind: kindFilter,
      status: filters.status,
      limit: filters.limit,
    });
  },

  async create(user, payload = {}) {
    const normalized = normalizeFinanceiroPayload(payload);
    const amount = Number(normalized.amount || 0);

    if (amount <= 0) {
      throw Object.assign(new Error("O valor deve ser maior que zero."), {
        statusCode: 400,
      });
    }

    if (!normalized.description) {
      throw Object.assign(new Error("A descrição é obrigatória."), {
        statusCode: 400,
      });
    }

    return FinanceiroRepository.create({
      ...normalized,
      type: normalized.type,
      amount,
      company_id: user.company_id || null,
    });
  },

  async update(user, id, payload = {}) {
    const companyId = user.company_id || null;
    const current = await FinanceiroRepository.find(id, companyId);
    if (!current) {
      throw Object.assign(new Error("Lançamento não encontrado."), {
        statusCode: 404,
      });
    }

    const next = {
      ...current,
      ...normalizeFinanceiroPayload({ ...current, ...payload }),
    };

    return FinanceiroRepository.update(id, {
      ...next,
      company_id: companyId,
    });
  },

  async markPaid(user, id) {
    const companyId = user.company_id || null;
    const current = await FinanceiroRepository.find(id, companyId);
    if (!current) {
      throw Object.assign(new Error("Lançamento não encontrado."), {
        statusCode: 404,
      });
    }

    return FinanceiroRepository.update(id, {
      status: "PAGO",
      paid_at: new Date(),
      company_id: companyId,
    });
  },

  async cancel(user, id) {
    const companyId = user.company_id || null;
    const current = await FinanceiroRepository.find(id, companyId);
    if (!current) {
      throw Object.assign(new Error("Lançamento não encontrado."), {
        statusCode: 404,
      });
    }

    return FinanceiroRepository.update(id, {
      status: "CANCELADO",
      company_id: companyId,
    });
  },

  async remove(user, id) {
    const removed = await FinanceiroRepository.softDelete(
      id,
      user.company_id || null,
    );

    if (!removed) {
      throw Object.assign(new Error("Lançamento não encontrado."), {
        statusCode: 404,
      });
    }

    return { ok: true };
  },

  async summary(user) {
    return FinanceiroRepository.summary({ companyId: user.company_id || null });
  },
};

function resolveStatus(task) {
  const pag = String(task.status_pagamento || "").toLowerCase();
  if (pag.includes("cancel")) return "CANCELADO";

  const isPaid =
    pag.includes("pago") ||
    pag.includes("conclu") ||
    pag.includes("entregue");

  if (isPaid) return "PAGO";

  if (task.due_date) {
    const due = new Date(task.due_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (!Number.isNaN(due.getTime()) && due < today) return "ATRASADO";
  }

  return "PENDENTE";
}

module.exports = {
  ...FinanceiroService,
  normalizeFinanceiroPayload,
  buildResumoFinanceiro,
  markPaidForReference: async function (referenceType, referenceId, companyId) {
    const record = await FinanceiroRepository.findByReference(
      referenceType,
      referenceId,
      companyId,
    );

    if (record) {
      return FinanceiroRepository.update(record.id, {
        status: "PAGO",
        paid_at: new Date(),
        company_id: companyId,
      });
    }

    return null;
  },
};
