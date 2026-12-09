// ============================================================================
// OPERACAO DE LOJA - PDV de balcao (Passo 9 do plano de realinhamento).
//
// Modulo ISOLADO: venda presencial de balcao. Nao faz parte da ideia
// original do sistema (controle de producao + entrega + autoatendimento) e
// nenhum outro modulo importa este modulo - so server/index.js o monta em
// /api/pdv. O PDV depende de pedidos (cria o pedido da venda) e de
// financeiro (baixa do recebimento), mas o nucleo nao depende dele.
//
// Decisao PENDENTE para o Davi: manter isolado como operacao de loja ou
// remover. Ver docs/operacao-de-loja.md. Nao remover nada sem essa decisao.
// ============================================================================

const PdvRepository = require("./repository");
const PedidosService = require("../pedidos/service");
const FinanceiroService = require("../financeiro/service");
const EventBus = require("../_events");

function normalizePdvPayload(payload = {}) {
  const items = Array.isArray(payload.items)
    ? payload.items.map((item) => ({
        product_id: item.product_id ?? item.productId ?? null,
        quantity: Math.max(
          Number.parseInt(item.quantity ?? item.qty ?? "1", 10) || 1,
          1,
        ),
        price: Number(item.price ?? item.valor_unitario ?? 0) || 0,
        product_name: String(item.product_name || item.name || "").trim(),
      }))
    : [];

  return {
    customer_name: String(
      payload.customer_name || payload.cliente || "",
    ).trim(),
    seller_name: String(payload.seller_name || payload.vendedor || "").trim(),
    forma_pagamento: String(payload.forma_pagamento || "")
      .trim()
      .toLowerCase(),
    status_pagamento:
      String(payload.status_pagamento || "PENDENTE")
        .trim()
        .toUpperCase()
        .replace(/\s+/g, " ") || "PENDENTE",
    customer_id: payload.customer_id || null,
    seller_id: payload.seller_id || null,
    description: String(payload.description || "").trim(),
    items,
  };
}

function buildResumoPdv({
  total = 0,
  recebido = 0,
  pendente = 0,
  count = 0,
} = {}) {
  return {
    total: Number(total || 0),
    recebido: Number(recebido || 0),
    pendente: Number(pendente || 0),
    count: Number(count || 0),
    em_aberto: Number(pendente || 0),
  };
}

const PdvService = {
  async products(user) {
    return PdvRepository.products(user.company_id || null);
  },

  async customers(user, search) {
    return PdvRepository.customers(user.company_id || null, search);
  },

  async createCustomer(user, payload) {
    if (!payload.name || !String(payload.name || "").trim()) {
      throw Object.assign(new Error("Nome do cliente ? obrigatorio."), {
        statusCode: 400,
      });
    }
    return PdvRepository.createCustomer({
      ...payload,
      company_id: user.company_id || null,
    });
  },

  async sellers(user) {
    return PdvRepository.sellers(user.company_id || null);
  },

  async checkout(user, payload) {
    if (
      !payload.items ||
      !Array.isArray(payload.items) ||
      !payload.items.length
    ) {
      throw Object.assign(
        new Error("A venda deve incluir ao menos um produto."),
        { statusCode: 400 },
      );
    }

    const catalog = await PdvRepository.products(user.company_id || null);
    const productsById = new Map(
      catalog.map((product) => [Number(product.id), product]),
    );
    const items = payload.items.map((item) => {
      const product = productsById.get(Number(item.product_id));
      if (!product) {
        throw Object.assign(
          new Error(
            "Um dos produtos selecionados não está disponível no catálogo.",
          ),
          { statusCode: 400 },
        );
      }
      return {
        product_id: product.id,
        product_name: product.name,
        quantity: Math.max(Number.parseInt(item.quantity, 10) || 1, 1),
        price: Number(product.price) || 0,
      };
    });

    const order = await PedidosService.createOrder(user, {
      title: payload.customer_name
        ? `Venda PDV - ${payload.customer_name}`
        : "Venda PDV",
      cliente: payload.customer_name || "Cliente Balcão",
      customer_id: payload.customer_id || null,
      seller_id: payload.seller_id || null,
      vendedor: payload.seller_name || "",
      items,
      forma_pagamento: payload.forma_pagamento || "",
      // A venda NÃO nasce paga: sem prova de pagamento, o recebível nasce
      // PENDENTE (syncReceivableFromOrder) e só vira PAGO por recebimento
      // registrado (payOrder / listener `pedido_pago`). O checkout não
      // sabe se o pagamento aconteceu — só recebe uma string.
      status_pagamento: payload.status_pagamento || "Pendente",
      description: payload.description || "",
      source: "pdv",
      company_id: user.company_id || null,
    });

    // A venda aconteceu; o pagamento, não necessariamente. O evento
    // informa a venda realizada, sem afirmar pagamento.
    EventBus.emit("pdv_venda_realizada", {
      pedido_id: order.id,
      company_id: user.company_id || null,
      amount: order.total_venda || 0,
      customer_id: payload.customer_id || null,
      timestamp: new Date().toISOString(),
    });

    return order;
  },

  async payOrder(user, id) {
    const companyId = user.company_id || null;
    const updated = await PedidosService.updateOrder(user, id, {
      status_pagamento: "Pago",
      paid_at: new Date(),
    });

    // Recebimento de verdade: registra a baixa no financeiro (tabela
    // `recebimentos`) em vez de herdar "Pago" por string de status.
    // Sem recebível para o pedido, processaBaixaReceber só loga e
    // retorna null. A falha da baixa não desfaz o pagamento registrado
    // no pedido: ela é logada para conciliação manual (mark-paid).
    try {
      await FinanceiroService.processaBaixaReceber({
        companyId,
        pedidoId: id,
        origem: "pdv",
        forma_pagamento: updated.forma_pagamento || "",
      });
    } catch (err) {
      console.error(
        "[PDV] payOrder: pedido marcado como pago, mas a baixa no financeiro falhou:",
        err.message,
      );
    }

    // Emit event for Financeiro module to process payment
    EventBus.emit("pdv_pedido_pago", {
      pedido_id: id,
      company_id: companyId,
      timestamp: new Date().toISOString(),
    });

    return updated;
  },

  async summary(user) {
    return PdvRepository.dailySummary(user.company_id || null);
  },
};

module.exports = {
  ...PdvService,
  normalizePdvPayload,
  buildResumoPdv,
};
