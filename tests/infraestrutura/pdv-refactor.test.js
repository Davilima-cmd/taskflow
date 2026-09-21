const test = require("node:test");
const assert = require("node:assert");
const EventBus = require("../../server/modules/_events");

// Mock services
const mockPedidosService = {
  createOrder: async (user, payload) => ({
    id: 1,
    title: payload.title,
    customer_name: payload.cliente,
    total_venda: 100.0,
    status_pagamento: payload.status_pagamento,
    company_id: payload.company_id,
  }),
  updateOrder: async (user, id, update) => ({
    id,
    ...update,
    company_id: user.company_id,
  }),
};

const mockPdvRepository = {
  products: async (companyId) => [
    { id: 1, name: "Produto A", price: 50.0, company_id: companyId },
    { id: 2, name: "Produto B", price: 100.0, company_id: companyId },
  ],
};

// Simple PDV service using events (refactored)
const PdvServiceRefactored = {
  async checkout(user, payload) {
    if (!payload.items || !Array.isArray(payload.items) || !payload.items.length) {
      throw Object.assign(new Error("A venda deve incluir ao menos um produto."), {
        statusCode: 400,
      });
    }

    const catalog = await mockPdvRepository.products(user.company_id || null);
    const productsById = new Map(
      catalog.map((product) => [Number(product.id), product]),
    );

    const items = payload.items.map((item) => {
      const product = productsById.get(Number(item.product_id));
      if (!product) {
        throw Object.assign(
          new Error("Um dos produtos selecionados não está disponível no catálogo."),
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

    // Creates order via PedidosService (direct dependency)
    const order = await mockPedidosService.createOrder(user, {
      title: payload.customer_name ? `Venda PDV - ${payload.customer_name}` : "Venda PDV",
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
    const updated = await mockPedidosService.updateOrder(user, id, {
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
};

test("PDV Refactor - Event-Driven Decoupling", async (t) => {
  await t.test("should emit pdv_venda_realizada event on checkout with pago status", async () => {
    const eventLog = [];
    const handler = (data) => {
      eventLog.push(data);
    };
    EventBus.on("pdv_venda_realizada", handler);

    const user = { company_id: 1, id: 1, role: "VENDEDOR" };
    const payload = {
      customer_name: "Cliente Teste",
      customer_id: 5,
      seller_id: 3,
      seller_name: "João",
      items: [{ product_id: 1, quantity: 2 }],
      status_pagamento: "Pago",
      forma_pagamento: "dinheiro",
    };

    const order = await PdvServiceRefactored.checkout(user, payload);

    assert.strictEqual(order.id, 1);
    assert.strictEqual(order.status_pagamento, "Pago");
    assert.strictEqual(eventLog.length, 1);
    assert.strictEqual(eventLog[0].pedido_id, 1);
    assert.strictEqual(eventLog[0].company_id, 1);
    assert.strictEqual(eventLog[0].amount, 100.0);

    EventBus.off("pdv_venda_realizada", handler);
  });

  await t.test("should emit pdv_pedido_pago event on payOrder", async () => {
    const eventLog = [];
    const handler = (data) => {
      eventLog.push(data);
    };
    EventBus.on("pdv_pedido_pago", handler);

    const user = { company_id: 1, id: 1 };
    const updated = await PdvServiceRefactored.payOrder(user, 42);

    assert.strictEqual(updated.id, 42);
    assert.strictEqual(updated.status_pagamento, "Pago");
    assert.strictEqual(eventLog.length, 1);
    assert.strictEqual(eventLog[0].pedido_id, 42);
    assert.strictEqual(eventLog[0].company_id, 1);

    EventBus.off("pdv_pedido_pago", handler);
  });

  await t.test("should not emit event if status_pagamento does not include 'pago'", async () => {
    const eventLog = [];
    const handler = (data) => {
      eventLog.push(data);
    };
    EventBus.on("pdv_venda_realizada", handler);

    const user = { company_id: 1, id: 1, role: "VENDEDOR" };
    const payload = {
      customer_name: "Cliente Teste",
      items: [{ product_id: 1, quantity: 2 }],
      status_pagamento: "Pendente",
      forma_pagamento: "credito",
    };

    const order = await PdvServiceRefactored.checkout(user, payload);

    assert.strictEqual(order.id, 1);
    assert.strictEqual(eventLog.length, 0, "Event should not be emitted for non-paid status");

    EventBus.off("pdv_venda_realizada", handler);
  });

  await t.test("should validate required items in checkout", async () => {
    const user = { company_id: 1, id: 1 };
    const payload = {
      customer_name: "Cliente Teste",
      items: [],
      status_pagamento: "Pago",
    };

    try {
      await PdvServiceRefactored.checkout(user, payload);
      assert.fail("Should throw error for empty items");
    } catch (err) {
      assert.strictEqual(err.statusCode, 400);
      assert.strictEqual(err.message, "A venda deve incluir ao menos um produto.");
    }
  });

  await t.test("should validate product availability", async () => {
    const user = { company_id: 1, id: 1 };
    const payload = {
      customer_name: "Cliente Teste",
      items: [{ product_id: 999, quantity: 1 }],
      status_pagamento: "Pago",
    };

    try {
      await PdvServiceRefactored.checkout(user, payload);
      assert.fail("Should throw error for unavailable product");
    } catch (err) {
      assert.strictEqual(err.statusCode, 400);
      assert.match(err.message, /não está disponível/);
    }
  });

  await t.test("should demonstrate Financeiro subscribing to pdv_venda_realizada event", async () => {
    // Simulates Financeiro module subscribing to PDV event
    const financeiro_ledger = [];
    const handler = (data) => {
      financeiro_ledger.push({
        tipo: "receita",
        pedido_id: data.pedido_id,
        amount: data.amount,
        company_id: data.company_id,
        timestamp: data.timestamp,
      });
    };
    EventBus.on("pdv_venda_realizada", handler);

    const user = { company_id: 1, id: 1, role: "VENDEDOR" };
    const payload = {
      customer_name: "Cliente Teste",
      items: [{ product_id: 2, quantity: 1 }],
      status_pagamento: "Pago",
    };

    const order = await PdvServiceRefactored.checkout(user, payload);

    // Financeiro should have recorded this as a receita (revenue)
    assert.strictEqual(financeiro_ledger.length, 1);
    assert.strictEqual(financeiro_ledger[0].tipo, "receita");
    assert.strictEqual(financeiro_ledger[0].pedido_id, order.id);
    assert.strictEqual(financeiro_ledger[0].amount, 100.0);

    EventBus.off("pdv_venda_realizada", handler);
  });
});
