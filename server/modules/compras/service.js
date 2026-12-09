const ComprasRepository = require("./repository");
const CompraStateMachine = require("./stateMachine");
const ApprovalService = require("../infraestrutura/approval/service");
const EventBus = require("../_events");

function normalizeCompraPayload(payload = {}) {
  return {
    fornecedor_id: payload.fornecedor_id ?? payload.fornecedorId ?? null,
    numero: payload.numero ? String(payload.numero).trim() : null,
    valor_total: Number(
      payload.valor_total ?? payload.amount ?? payload.total ?? 0,
    ),
    status:
      String(payload.status || "DRAFT")
        .trim()
        .toUpperCase() || "DRAFT",
    data_pedido: payload.data_pedido || payload.data || null,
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

    const companyId = user.company_id || null;

    // Verifica se requer aprovação com base no valor
    const requiresApproval = await ApprovalService.checkRequired(
      "solicitacao_compra",
      data.valor_total,
      user && user.role,
      companyId,
    );

    let status = data.status || "DRAFT";
    if (requiresApproval) {
      status = "PENDING_APPROVAL";
    } else if (status === "DRAFT") {
      // Sem exigência de alçada: compra já nasce liberada para virar pedido.
      status = "APPROVED";
    }

    const compra = await ComprasRepository.create({
      ...data,
      company_id: companyId,
      status,
    });

    if (requiresApproval) {
      const approvers = await ApprovalService.getApprovers(
        "solicitacao_compra",
        data.valor_total,
        companyId,
      );
      EventBus.emit("compra_aguardando_aprovacao", {
        compra_id: compra.id,
        valor_total: data.valor_total,
        company_id: companyId,
        approvers: (approvers || []).map((a) => ({ id: a.id, name: a.name, email: a.email })),
        solicitante_id: user.id,
      });
    }

    return compra;
  },

  async update(user, id, payload = {}) {
    const companyId = user.company_id || null;
    const current = await ComprasRepository.findById(id, companyId);
    if (!current) {
      throw Object.assign(new Error("Compra não encontrada."), {
        statusCode: 404,
      });
    }

    const next = {
      ...current,
      ...normalizeCompraPayload({ ...current, ...payload }),
    };

    // Se status mudou, usa state machine para validar transição
    if (payload.status && String(payload.status).toUpperCase() !== String(current.status).toUpperCase()) {
      await CompraStateMachine.transicionar(
        current,
        payload.status,
        user.id,
        companyId,
      );
      return ComprasRepository.findById(id, companyId);
    }

    return ComprasRepository.update(id, companyId, next);
  },

  async approve(user, id) {
    const companyId = user.company_id || null;
    const current = await ComprasRepository.findById(id, companyId);
    if (!current) {
      throw Object.assign(new Error("Compra não encontrada."), {
        statusCode: 404,
      });
    }

    if (current.status !== "PENDING_APPROVAL") {
      throw Object.assign(new Error("Compra não está aguardando aprovação."), {
        statusCode: 400,
      });
    }

    await CompraStateMachine.transicionar(current, "APPROVED", user.id, companyId);
    return ComprasRepository.findById(id, companyId);
  },

  async reject(user, id, motivo) {
    const companyId = user.company_id || null;
    const current = await ComprasRepository.findById(id, companyId);
    if (!current) {
      throw Object.assign(new Error("Compra não encontrada."), {
        statusCode: 404,
      });
    }

    if (current.status !== "PENDING_APPROVAL") {
      throw Object.assign(new Error("Compra não está aguardando aprovação."), {
        statusCode: 400,
      });
    }

    await CompraStateMachine.transicionar(current, "REJECTED", user.id, companyId);
    EventBus.emit("compra_rejeitada", {
      compra_id: id,
      motivo: motivo || null,
      rejeitado_por: user.id,
      company_id: companyId,
    });
    return ComprasRepository.findById(id, companyId);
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

  async receive(user, id, itens = []) {
    const companyId = user.company_id || null;
    const current = await ComprasRepository.findById(id, companyId);
    if (!current) {
      throw Object.assign(new Error("Compra não encontrada."), {
        statusCode: 404,
      });
    }

    if (current.status !== "ORDERED") {
      throw Object.assign(new Error("Compra não está aprovada/ordenada para recebimento."), {
        statusCode: 400,
      });
    }

    // Itens recebidos (a compra não tem tabela de itens: quem recebe informa
    // o que entrou — o listener usa essa lista para a entrada no estoque).
    const itensRecebidos = (Array.isArray(itens) ? itens : [])
      .map((item) => ({
        produto_id: Number(item.produto_id ?? item.product_id ?? 0) || null,
        quantidade: Math.max(parseInt(item.quantidade ?? item.quantity ?? "0", 10) || 0, 0),
        custo_unitario: Number(item.custo_unitario ?? item.price ?? 0) || 0,
        armazem_id: Number(item.armazem_id ?? item.armazemId ?? 0) || null,
      }))
      .filter((item) => item.produto_id && item.quantidade > 0);

    await CompraStateMachine.transicionar(current, "RECEIVED", user.id, companyId);
    EventBus.emit("compra_recebida", {
      compra_id: id,
      company_id: companyId,
      recebido_por: user.id,
      itens: itensRecebidos,
    });
    return ComprasRepository.findById(id, companyId);
  },
};

module.exports = {
  ...ComprasService,
  normalizeCompraPayload,
  buildResumoCompras,
};
