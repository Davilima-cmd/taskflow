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

    const existing = await FinanceiroRepository.findByReference(
      "pedido",
      task.id,
      companyId,
    );

    // Um título já baixado (PAGO) nunca volta a PENDENTE/ATRASADO por
    // sincronização: a baixa só existe porque há um recebimento registrado
    // (ver registrarRecebimento). A sincronização só atualiza valor,
    // descrição, forma de pagamento e vencimento.
    const status =
      existing && existing.status === "PAGO" ? "PAGO" : resolveStatus(task);

    const cliente = task.cliente || task.customer_name || "Cliente Balcão";
    const description = `Pedido #${task.id} - ${cliente}`;

    if (existing) {
      return FinanceiroRepository.update(existing.id, {
        amount,
        status,
        description,
        payment_method: task.forma_pagamento || existing.payment_method,
        due_date: task.due_date || existing.due_date,
        paid_at: status === "PAGO" ? existing.paid_at || new Date() : null,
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

  /**
   * Registra o recebimento (baixa) de um título a receber.
   * Caminho único que cria PAGO (ver FinanceiroRepository.registrarRecebimento):
   * grava a linha em `recebimentos` e marca o título como PAGO na mesma
   * transação. Idempotente — um título só tem um recebimento.
   */
  async registrarRecebimento({
    financialRecordId,
    companyId,
    forma_pagamento = "",
    origem = "manual",
    observacao = null,
  }) {
    return FinanceiroRepository.registrarRecebimento({
      financialRecordId,
      companyId,
      forma_pagamento,
      origem,
      observacao,
    });
  },

  /**
   * Baixa do contas a receber de um pedido — contrato do listener
   * `pedido_pago` do Event Bus (server/modules/_eventListeners.js).
   *
   * Payload: { companyId, pedidoId } (+ opcionais: forma_pagamento,
   * origem, observacao). Aceita também os aliases snake_case
   * (company_id / pedido_id), padrão dos emissores atuais.
   *
   * Localiza o recebível pelo vínculo que syncReceivableFromOrder cria
   * (reference_type "pedido" + reference_id = id do pedido) e dá baixa
   * nele com um registro de recebimento de verdade (tabela
   * `recebimentos`) — nunca por string de status. Sem recebível para o
   * pedido, não faz nada destrutivo: loga e retorna null. Idempotente:
   * chamar de novo para um título já baixado devolve o recebimento
   * existente, sem duplicar.
   */
  async processaBaixaReceber(payload = {}) {
    const companyId = payload.companyId ?? payload.company_id ?? null;
    const pedidoId = payload.pedidoId ?? payload.pedido_id ?? null;
    if (!pedidoId) {
      console.log(
        "[Financeiro] processaBaixaReceber sem pedidoId; nada a baixar.",
      );
      return null;
    }

    const titulo = await FinanceiroRepository.findByReference(
      "pedido",
      pedidoId,
      companyId,
    );
    if (!titulo) {
      console.log(
        `[Financeiro] processaBaixaReceber: sem recebível para o pedido #${pedidoId}; nada a baixar.`,
      );
      return null;
    }

    const { recebimento, titulo: tituloBaixado } =
      await FinanceiroRepository.registrarRecebimento({
        financialRecordId: titulo.id,
        companyId,
        forma_pagamento:
          payload.forma_pagamento || titulo.payment_method || "",
        origem: payload.origem || "pedido_pago",
        observacao: payload.observacao || null,
      });
    return { recebimento, titulo: tituloBaixado };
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

    // Um lançamento não nasce PAGO: PAGO só existe via recebimento
    // registrado (registrarRecebimento). Quem cria um título já recebido
    // deve criar como PENDENTE e dar baixa em seguida (markPaid).
    const status =
      normalized.status === "PAGO" ? "PENDENTE" : normalized.status;

    return FinanceiroRepository.create({
      ...normalized,
      status,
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

    // A baixa não acontece por edição direta do status: PAGO só existe
    // via recebimento registrado (registrarRecebimento / markPaid).
    if (next.status === "PAGO" && current.status !== "PAGO") {
      next.status = current.status;
    }

    return FinanceiroRepository.update(id, {
      ...next,
      company_id: companyId,
    });
  },

  async markPaid(user, id, opts = {}) {
    const companyId = user.company_id || null;
    const current = await FinanceiroRepository.find(id, companyId);
    if (!current) {
      throw Object.assign(new Error("Lançamento não encontrado."), {
        statusCode: 404,
      });
    }

    // Baixa por tipo: RECEITA registra o recebimento, DESPESA registra o
    // pagamento (tabela `pagamentos`, migration 008). Sem linha de baixa,
    // não há PAGO — nos dois lados.
    if (String(current.type || "").toUpperCase() === "DESPESA") {
      const { titulo } = await FinanceiroRepository.registrarPagamento({
        financialRecordId: id,
        companyId,
        forma_pagamento: opts.forma_pagamento || current.payment_method || "",
        origem: opts.origem || "manual",
        observacao: opts.observacao || null,
      });
      return titulo;
    }

    const { titulo } = await FinanceiroRepository.registrarRecebimento({
      financialRecordId: id,
      companyId,
      forma_pagamento: opts.forma_pagamento || current.payment_method || "",
      origem: opts.origem || "manual",
      observacao: opts.observacao || null,
    });
    return titulo;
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

  // Entrega/conclusão NÃO é pagamento: PAGO só existe quando há um
  // recebimento registrado (registrarRecebimento / processaBaixaReceber).
  // Por isso esta função nunca retorna "PAGO" — nem por status_pagamento
  // "pago"/"concluído"/"entregue", nem por nome de coluna do kanban
  // (que nem chega aqui). Um título já PAGO é preservado por
  // syncReceivableFromOrder, não por esta função.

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
  resolveStatus,
  markPaidForReference: async function (
    referenceType,
    referenceId,
    companyId,
    opts = {},
  ) {
    const record = await FinanceiroRepository.findByReference(
      referenceType,
      referenceId,
      companyId,
    );

    if (!record) return null;

    // Baixa por referência: registra o recebimento e só então marca PAGO.
    const { titulo } = await FinanceiroRepository.registrarRecebimento({
      financialRecordId: record.id,
      companyId,
      forma_pagamento: opts.forma_pagamento || record.payment_method || "",
      origem: opts.origem || "manual",
      observacao: opts.observacao || null,
    });
    return titulo;
  },
};
