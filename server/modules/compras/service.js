const ComprasRepository = require("./repository");

function normalizeCompraPayload(payload = {}) {
  return {
    fornecedor_id: payload.fornecedor_id ?? payload.fornecedorId ?? null,
    numero: payload.numero ? String(payload.numero).trim() : null,
    valor_total: Number(
      payload.valor_total ?? payload.amount ?? payload.total ?? 0,
    ),
    status:
      String(payload.status || "PENDENTE")
        .trim()
        .toUpperCase() || "PENDENTE",
    data_pedido: payload.data_pedido || payload.data || null,
    data_recebimento:
      payload.data_recebimento || payload.data_recebimento || null,
    observacoes: payload.observacoes
      ? String(payload.observacoes).trim()
      : payload.observacao
        ? String(payload.observacao).trim()
        : null,
  };
}

function buildResumoCompras({
  total = 0,
  pendente = 0,
  recebido = 0,
  atrasado = 0,
} = {}) {
  const totalValue = Number(total || 0);
  const pending = Number(pendente || 0);
  const received = Number(recebido || 0);
  const overdue = Number(atrasado || 0);

  return {
    total: totalValue,
    pendente: pending,
    recebido: received,
    atrasado: overdue,
    em_aberto: pending + overdue,
  };
}

const ComprasService = {
  async list(user, filters = {}) {
    return ComprasRepository.list(user.company_id || null, filters);
  },

  async get(user, id) {
    const item = await ComprasRepository.findById(id, user.company_id || null);
    if (!item) {
      throw Object.assign(new Error("Compra não encontrada."), {
        statusCode: 404,
      });
    }
    return item;
  },

  async create(user, payload = {}) {
    const data = normalizeCompraPayload(payload);

    if (!data.fornecedor_id) {
      throw Object.assign(new Error("Fornecedor é obrigatório."), {
        statusCode: 400,
      });
    }

    if (!Number.isFinite(data.valor_total) || data.valor_total <= 0) {
      throw Object.assign(new Error("Valor total deve ser maior que zero."), {
        statusCode: 400,
      });
    }

    return ComprasRepository.create({
      ...data,
      company_id: user.company_id || null,
    });
  },

  async update(user, id, payload = {}) {
    const current = await ComprasRepository.findById(
      id,
      user.company_id || null,
    );
    if (!current) {
      throw Object.assign(new Error("Compra não encontrada."), {
        statusCode: 404,
      });
    }

    const next = {
      ...current,
      ...normalizeCompraPayload({ ...current, ...payload }),
    };

    return ComprasRepository.update(id, user.company_id || null, next);
  },

  async remove(user, id) {
    const removed = await ComprasRepository.softDelete(
      id,
      user.company_id || null,
    );
    if (!removed) {
      throw Object.assign(new Error("Compra não encontrada."), {
        statusCode: 404,
      });
    }
    return { ok: true };
  },

  async summary(user) {
    return ComprasRepository.summary(user.company_id || null);
  },
};

module.exports = {
  ...ComprasService,
  normalizeCompraPayload,
  buildResumoCompras,
};
