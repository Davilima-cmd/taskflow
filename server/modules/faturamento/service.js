const FaturamentoRepository = require("./repository");

function normalizeFaturamentoPayload(payload = {}) {
  return {
    cliente: String(payload.cliente || payload.customer_name || "").trim(),
    documento: payload.documento ? String(payload.documento).trim() : null,
    valor_total: Number(
      payload.valor_total ?? payload.amount ?? payload.total ?? 0,
    ),
    status:
      String(payload.status || "PENDENTE")
        .trim()
        .toUpperCase() || "PENDENTE",
    vencimento: payload.vencimento || payload.due_date || null,
    observacoes: payload.observacoes
      ? String(payload.observacoes).trim()
      : null,
  };
}

function buildResumoFaturamento({
  total = 0,
  pendente = 0,
  pago = 0,
  atrasado = 0,
} = {}) {
  const totalValue = Number(total || 0);
  const pending = Number(pendente || 0);
  const paid = Number(pago || 0);
  const overdue = Number(atrasado || 0);

  return {
    total: totalValue,
    pendente: pending,
    pago: paid,
    atrasado: overdue,
    em_aberto: pending + overdue,
  };
}

const FaturamentoService = {
  async list(user, filters = {}) {
    return FaturamentoRepository.list(user.company_id || null, filters);
  },

  async get(user, id) {
    const item = await FaturamentoRepository.findById(
      id,
      user.company_id || null,
    );
    if (!item)
      throw Object.assign(new Error("Faturamento não encontrado."), {
        statusCode: 404,
      });
    return item;
  },

  async create(user, payload = {}) {
    const data = normalizeFaturamentoPayload(payload);
    if (!data.cliente)
      throw Object.assign(new Error("Cliente é obrigatório."), {
        statusCode: 400,
      });
    if (data.valor_total <= 0)
      throw Object.assign(new Error("Valor total deve ser maior que zero."), {
        statusCode: 400,
      });

    return FaturamentoRepository.create({
      ...data,
      company_id: user.company_id || null,
      status: data.status || "PENDENTE",
    });
  },

  async update(user, id, payload = {}) {
    const current = await FaturamentoRepository.findById(
      id,
      user.company_id || null,
    );
    if (!current)
      throw Object.assign(new Error("Faturamento não encontrado."), {
        statusCode: 404,
      });
    const next = {
      ...current,
      ...normalizeFaturamentoPayload({ ...current, ...payload }),
    };
    return FaturamentoRepository.update(id, user.company_id || null, next);
  },

  async remove(user, id) {
    const removed = await FaturamentoRepository.softDelete(
      id,
      user.company_id || null,
    );
    if (!removed)
      throw Object.assign(new Error("Faturamento não encontrado."), {
        statusCode: 404,
      });
    return { ok: true };
  },

  async summary(user) {
    return FaturamentoRepository.summary(user.company_id || null);
  },
};

module.exports = {
  ...FaturamentoService,
  normalizeFaturamentoPayload,
  buildResumoFaturamento,
};
