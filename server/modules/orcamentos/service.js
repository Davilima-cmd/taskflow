const OrcamentosRepository = require("./repository");
const PedidosService = require("../pedidos/service");

const STATUS_VALIDOS = ["ABERTO", "APROVADO", "RECUSADO", "CONVERTIDO"];

function normalizeOrcamentoPayload(payload = {}) {
  return {
    vendedor: payload.vendedor ? String(payload.vendedor).trim() : "",
    cliente: payload.cliente
      ? String(payload.cliente).trim()
      : payload.customer_name
        ? String(payload.customer_name).trim()
        : "",
    customer_id: payload.customer_id || null,
    seller_id: payload.seller_id || null,
    status:
      String(payload.status || "ABERTO")
        .trim()
        .toUpperCase() || "ABERTO",
    validade: payload.validade || payload.data_validade || null,
    observacoes: payload.observacoes
      ? String(payload.observacoes).trim()
      : null,
  };
}

function normalizeItens(itens) {
  return (Array.isArray(itens) ? itens : []).map((it) => ({
    product_id: Number(it.product_id || it.produto_id || 0) || null,
    product_name: String(it.product_name || it.name || "").trim(),
    quantidade: Math.max(parseInt(it.quantidade || it.quantity || "1", 10), 1),
    preco_unitario: parseFloat(it.preco_unitario || it.price || 0) || 0,
  }));
}

function valorTotalItens(itens) {
  return Math.round(
    itens.reduce(
      (acc, it) => acc + Number(it.quantidade) * Number(it.preco_unitario || 0),
      0,
    ) * 100,
  ) / 100;
}

const OrcamentosService = {
  async list(user, filters = {}) {
    return OrcamentosRepository.list(user.company_id || null, filters);
  },

  async get(user, id) {
    const companyId = user.company_id || null;
    const orcamento = await OrcamentosRepository.findById(id, companyId);
    if (!orcamento) {
      throw Object.assign(new Error("Orçamento não encontrado."), {
        statusCode: 404,
      });
    }
    const itens = await OrcamentosRepository.itensForOrcamento(id, companyId);
    return { ...orcamento, itens };
  },

  async create(user, payload = {}) {
    const companyId = user.company_id || null;
    const data = normalizeOrcamentoPayload(payload);
    if (!data.cliente) {
      throw Object.assign(new Error("Cliente é obrigatório."), {
        statusCode: 400,
      });
    }
    const itens = normalizeItens(payload.itens);
    if (!itens.length) {
      throw Object.assign(
        new Error("O orçamento precisa de ao menos um item."),
        { statusCode: 400 },
      );
    }
    if (!STATUS_VALIDOS.includes(data.status)) {
      throw Object.assign(
        new Error(`Status inválido. Valores aceitos: ${STATUS_VALIDOS.join(", ")}.`),
        { statusCode: 400 },
      );
    }

    const criado = await OrcamentosRepository.create({
      ...data,
      valor_total:
        payload.valor_total !== undefined && payload.valor_total !== ""
          ? Number(payload.valor_total) || 0
          : valorTotalItens(itens),
      company_id: companyId,
    });
    const itensCriados = await OrcamentosRepository.insertItens(
      criado.id,
      itens,
      companyId,
    );
    return { ...criado, itens: itensCriados };
  },

  async update(user, id, payload = {}) {
    const companyId = user.company_id || null;
    const current = await OrcamentosRepository.findById(id, companyId);
    if (!current) {
      throw Object.assign(new Error("Orçamento não encontrado."), {
        statusCode: 404,
      });
    }
    // Orçamento convertido ou recusado não muda mais: o pedido já existe
    // (ou o orçamento foi descartado).
    if (["CONVERTIDO", "RECUSADO"].includes(String(current.status || "").toUpperCase())) {
      throw Object.assign(
        new Error(`Orçamento ${current.status} não pode ser alterado.`),
        { statusCode: 400 },
      );
    }

    const data = normalizeOrcamentoPayload({ ...current, ...payload });
    if (!STATUS_VALIDOS.includes(data.status)) {
      throw Object.assign(
        new Error(`Status inválido. Valores aceitos: ${STATUS_VALIDOS.join(", ")}.`),
        { statusCode: 400 },
      );
    }
    const itens = Array.isArray(payload.itens)
      ? normalizeItens(payload.itens)
      : null;
    if (itens && !itens.length) {
      throw Object.assign(
        new Error("O orçamento precisa de ao menos um item."),
        { statusCode: 400 },
      );
    }

    const updated = await OrcamentosRepository.update(id, companyId, {
      ...data,
      valor_total:
        payload.valor_total !== undefined && payload.valor_total !== ""
          ? Number(payload.valor_total) || 0
          : itens
            ? valorTotalItens(itens)
            : current.valor_total,
    });
    let itensAtuais = null;
    if (itens) {
      itensAtuais = await OrcamentosRepository.replaceItens(id, itens, companyId);
    } else {
      itensAtuais = await OrcamentosRepository.itensForOrcamento(id, companyId);
    }
    return { ...updated, itens: itensAtuais };
  },

  async remove(user, id) {
    const removed = await OrcamentosRepository.softDelete(
      id,
      user.company_id || null,
    );
    if (!removed) {
      throw Object.assign(new Error("Orçamento não encontrado."), {
        statusCode: 404,
      });
    }
    return { ok: true };
  },

  /**
   * Conversão orçamento → pedido.
   *
   * Cria o pedido via PedidosService.createOrder — que já reserva o
   * estoque e já pode nascer "aguardando estoque" (decisão Davi,
   * 2026-12-09) — e marca o orçamento como CONVERTIDO com o pedido
   * vinculado. Só converte orçamento ABERTO ou APROVADO; o financeiro
   * do pedido NÃO nasce aqui: nasce do doc. saída (ver
   * documentos_saida/service.js).
   */
  async converter(user, id) {
    const companyId = user.company_id || null;
    const orcamento = await OrcamentosRepository.findById(id, companyId);
    if (!orcamento) {
      throw Object.assign(new Error("Orçamento não encontrado."), {
        statusCode: 404,
      });
    }
    if (!["ABERTO", "APROVADO"].includes(String(orcamento.status || "").toUpperCase())) {
      throw Object.assign(
        new Error(
          `Só orçamento ABERTO ou APROVADO pode virar pedido (atual: ${orcamento.status}).`,
        ),
        { statusCode: 400 },
      );
    }

    const itens = await OrcamentosRepository.itensForOrcamento(id, companyId);
    if (!itens.length) {
      throw Object.assign(
        new Error("O orçamento não tem itens para virar pedido."),
        { statusCode: 400 },
      );
    }

    const pedido = await PedidosService.createOrder(user, {
      title: `Orçamento #${orcamento.id} - ${orcamento.cliente || "Cliente"}`,
      cliente: orcamento.cliente || "",
      customer_id: orcamento.customer_id || null,
      seller_id: orcamento.seller_id || null,
      vendedor: orcamento.vendedor || "",
      valor_total: orcamento.valor_total,
      description: orcamento.observacoes || "",
      source: "orcamento",
      items: itens.map((it) => ({
        product_id: it.product_id,
        product_name: it.product_name,
        quantity: Number(it.quantidade),
        price: Number(it.preco_unitario),
      })),
    });

    const convertido = await OrcamentosRepository.update(id, companyId, {
      status: "CONVERTIDO",
      pedido_id: pedido.id,
    });
    return { ...convertido, itens, pedido };
  },
};

module.exports = {
  ...OrcamentosService,
  normalizeOrcamentoPayload,
  STATUS_VALIDOS,
};
