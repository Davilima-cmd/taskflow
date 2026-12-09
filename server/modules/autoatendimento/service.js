const AutoAtendimentoRepository = require("./repository");
const FinanceiroService = require("../financeiro/service");
const wsHub = require("../_ws");

const AutoAtendimentoService = {
  async publicConfig() {
    const company = await AutoAtendimentoRepository.firstCompany();
    const companyId = company ? company.id : null;
    const settings = await AutoAtendimentoRepository.settings(companyId);
    const products = await AutoAtendimentoRepository.publicCatalog(companyId);
    return {
      store: company ? (company.trade_name || company.legal_name || "Nuestra Tienda") : "Nuestra Tienda",
      pix_qr: settings.pix_qr || null,
      instructions: settings.payment_instructions || "Realiza el pago por transferencia o PIX y adjunta el comprobante para validaci?n.",
      company_id: companyId,
      products,
    };
  },

  async submitOrder(payload) {
    const company = await AutoAtendimentoRepository.firstCompany();
    const companyId = company ? company.id : null;
    if (!payload.items || !Array.isArray(payload.items) || !payload.items.length) {
      throw Object.assign(new Error("Selecciona al menos un producto."), { statusCode: 400 });
    }
    const customerName = String(payload.customer_name || "Cliente").trim();

    let customer = null;
    if (payload.phone) {
      customer = await AutoAtendimentoRepository.existingCustomer(payload.phone, companyId);
    }
    if (!customer) {
      customer = await AutoAtendimentoRepository.createCustomer({
        name: customerName,
        phone: payload.phone || "",
        email: payload.email || "",
        notes: "Cliente autoatendimento",
        company_id: companyId,
      });
    }

    const products = await AutoAtendimentoRepository.publicProductsByIds(
      payload.items.map((item) => item.product_id),
      companyId,
    );
    const productsById = new Map(products.map((product) => [Number(product.id), product]));
    const items = payload.items.map((it) => {
      const product = productsById.get(Number(it.product_id));
      if (!product) {
        throw Object.assign(new Error("Produto inválido ou indisponível."), { statusCode: 400 });
      }
      return {
        product_id: product.id,
        product_name: product.name,
        quantity: Math.max(parseInt(it.quantity || "1", 10), 1),
        price: Number(product.price) || 0,
      };
    });
    const total = items.reduce((acc, it) => acc + it.price * it.quantity, 0);

    const board = await AutoAtendimentoRepository.firstCompanyBoard(companyId);
    const column = board
      ? await AutoAtendimentoRepository.firstColumn(board.id, companyId)
      : null;

    const order = await AutoAtendimentoRepository.createOrder({
      board_id: board ? board.id : null,
      column_id: column ? column.id : null,
      title: `Pedido Autoatendimento - ${customerName}`,
      description: payload.notes || "",
      priority: "normal",
      position: 1,
      company_id: companyId,
      cliente: customerName,
      sabor: "Outro",
      tamanho: "",
      tipo_casca: "Preto",
      qtd_casca: 1,
      quantidade: 1,
      valor_unitario: total,
      valor_total: Math.round(total * 100) / 100,
      status_pagamento: "Pendente",
      forma_pagamento: payload.payment_method || "PIX",
      vendedor: "",
      customer_id: customer ? customer.id : null,
      seller_id: null,
      source: "autoatendimento",
    });

    if (order.id) {
      await AutoAtendimentoRepository.insertOrderItems(order.id, items, companyId);
      await FinanceiroService.syncReceivableFromOrder(order, companyId);

      // ?? Notifica??o em tempo real para o Dashboard do Operador
      wsHub.emit("autoatendimento:new", {
        order_id: order.id,
        customer_name: customerName,
        total: order.valor_total,
        created_at: new Date().toISOString(),
      });
    }

    return { ok: true, order_id: order.id, total: order.valor_total };
  },

  async submitReceipt(payload, imageUrl) {
    if (!payload.order_id || !imageUrl) {
      throw Object.assign(new Error("order_id e comprovante são obrigatórios."), { statusCode: 400 });
    }
    const company = await AutoAtendimentoRepository.firstCompany();
    const order = company
      ? await AutoAtendimentoRepository.findPublicOrder(payload.order_id, company.id)
      : null;
    if (!order) {
      throw Object.assign(new Error("Pedido não encontrado."), { statusCode: 404 });
    }
    const receipt = await AutoAtendimentoRepository.createReceipt({
      order_id: payload.order_id,
      customer_name: payload.customer_name || "",
      image_url: imageUrl,
      status: "PENDENTE",
      company_id: order.company_id,
    });

    wsHub.emit("autoatendimento:payment", {
      receipt_id: receipt.id,
      order_id: payload.order_id,
      status: "PENDENTE",
      created_at: new Date().toISOString(),
    });
    return receipt;
  },

  async listOrders(user, status) {
    return AutoAtendimentoRepository.listSelfOrders(user.company_id || null, status);
  },

  async getOrderWithReceipts(user, id) {
    const order = await AutoAtendimentoRepository.findOrder(id, user.company_id || null);
    if (!order) {
      throw Object.assign(new Error("Pedido n?o encontrado."), { statusCode: 404 });
    }
    order.receipts = await AutoAtendimentoRepository.receiptsForOrder(id);
    return order;
  },

  async validateReceipt(user, id, status) {
    const allowed = ["AUTORIZADO", "RECHAZADO", "PENDENTE"];
    const finalStatus = String(status || "").toUpperCase();
    if (!allowed.includes(finalStatus)) {
      throw Object.assign(new Error("Status inv?lido (AUTORIZADO/RECHAZADO/PENDENTE)."), { statusCode: 400 });
    }
    const receipt = await AutoAtendimentoRepository.updateReceipt(id, {
      status: finalStatus,
      validated_by: user.id,
      validated_at: new Date(),
    });

    if (finalStatus === "AUTORIZADO") {
      // Comprovante validado = pagamento confirmado: baixa de verdade
      // (registro em `recebimentos`), não mais via string "Pago" em
      // syncReceivableFromOrder — resolveStatus não marca PAGO por
      // status desde a separação entrega/pagamento.
      await FinanceiroService.processaBaixaReceber({
        companyId: user.company_id || null,
        pedidoId: receipt.order_id,
        origem: "autoatendimento",
      });
    }

    wsHub.emit("autoatendimento:receipt-validated", {
      receipt_id: id,
      order_id: receipt.order_id,
      status: finalStatus,
    });
    return receipt;
  },

  async markOrderPaid(user, id) {
    const raw = await AutoAtendimentoRepository.findOrder(id, user.company_id || null);
    if (!raw) {
      throw Object.assign(new Error("Pedido n?o encontrado."), { statusCode: 404 });
    }
    const updated = await AutoAtendimentoRepository.updateOrderPayment(id, {
      status_pagamento: "Pago",
      paid_at: new Date(),
      company_id: user.company_id || null,
    });
    await FinanceiroService.markPaidForReference("pedido", id, user.company_id || null, {
      origem: "autoatendimento",
    });
    wsHub.emit("autoatendimento:payment", {
      order_id: id,
      status: "AUTORIZADO",
    });
    return updated;
  },

  async summary(user) {
    return AutoAtendimentoRepository.summary(user.company_id || null);
  },
};

module.exports = AutoAtendimentoService;
