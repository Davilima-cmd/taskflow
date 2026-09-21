const PdvRepository = require("./repository");
const PedidosService = require("../pedidos/service");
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
      status_pagamento: payload.status_pagamento || "Pago",
      description: payload.description || "",
      source: "pdv",
      company_id: user.company_id || null,
    });

    // Emit event for other modules (e.g., Financeiro) to handle payment
    if (
      payload.status_pagamento === undefined ||
      String(payload.status_pagamento || "")
        .toLowerCase()
        .includes("pago")
    ) {
      EventBus.emit("pdv_venda_realizada", {
        pedido_id: order.id,
        company_id: user.company_id || null,
        amount: order.total_venda || 0,
        customer_id: payload.customer_id || null,
        timestamp: new Date().toISOString(),
      });
    }

    return order;
  },

  async payOrder(user, id) {
    const companyId = user.company_id || null;
    const updated = await PedidosService.updateOrder(user, id, {
      status_pagamento: "Pago",
      paid_at: new Date(),
    });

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
