const AutoAtendimentoRepository = require("./repository");
const FinanceiroService = require("../financeiro/service");
const PedidosService = require("../pedidos/service");
const DocumentosSaidaService = require("../documentos_saida/service");
const wsHub = require("../_ws");

/**
 * Emissão de eventos do autoatendimento (best-effort, nunca derruba o fluxo).
 *
 * O broadcast global `wsHub.emit` foi removido de `server/modules/_ws.js`
 * (vazamento entre tenants) e ainda não existe uma sala por empresa para
 * estes eventos — as chamadas antigas quebravam o fluxo com
 * `TypeError: wsHub.emit is not a function`. Até haver um canal por empresa
 * (ver relatório do passo 8), a notificação em tempo real fica desativada
 * de forma silenciosa e o pedido/comprovante segue normalmente.
 */
function emitAutoatendimento(event, payload) {
  if (wsHub && typeof wsHub.emit === "function") {
    try {
      wsHub.emit(event, payload);
    } catch (err) {
      console.error(`[AutoAtendimento] Falha ao emitir ${event}:`, err.message);
    }
  }
}

/**
 * Emite o doc. saída do pedido cujo comprovante foi autorizado.
 *
 * Tentativa 1: com a checagem de ordem de produção ativa (regra da ideia
 * original — só vende produto finalizado). Se bloquear por falta de
 * quantidade finalizada, tentativa 2: emite com o flag explícito
 * `sem_ordem_producao` e a decisão registrada em `observacoes` — é o
 * operador, ao autorizar o comprovante, quem decide que o pedido pode
 * sair antes do apontamento de produção. O bypass fica gravado no
 * documento (`sem_ordem_producao = 1`) e na resposta
 * (`saida_sem_producao: true`); a alternativa estrita (esperar o
 * apontamento da cozinha antes de emitir) é só remover a tentativa 2.
 *
 * Falha por falta de reserva (pedido "aguardando estoque") NÃO é
 * contornada: a saída fica pendente e a validação do comprovante segue
 * (a baixa só existe depois que o título nascer da saída).
 */
async function emitirSaidaDoPedido(user, pedidoId) {
  try {
    return await DocumentosSaidaService.create(user, { pedido_id: pedidoId });
  } catch (err) {
    const message = String((err && err.message) || "");
    const bloqueadoPorProducao =
      /ordem de produ/i.test(message) || /finalizad/i.test(message);
    if (!bloqueadoPorProducao) throw err;
    return DocumentosSaidaService.create(user, {
      pedido_id: pedidoId,
      sem_ordem_producao: true,
      observacoes:
        "Saída emitida na validação do comprovante do autoatendimento sem " +
        "quantidade finalizada na ordem de produção — decisão do operador " +
        "ao autorizar o comprovante.",
    });
  }
}

function onlyDigits(value) {
  return String(value || "").replace(/\D/g, "");
}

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
      // Instagram/Messenger (passo 8): URLs configuráveis na tabela
      // `settings` (chaves `instagram_url` e `messenger_url`). Vazias por
      // padrão — nenhum endereço real é inventado. Sem configuração, a
      // página /pedir simplesmente não exibe os links.
      instagram_url: settings.instagram_url || null,
      messenger_url: settings.messenger_url || null,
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

    // Pedido público passa pelo fluxo normal do pedido (passo 8, pendência
    // do lote 1): `PedidosService.createOrder` reserva o estoque por item
    // (parcial quando não há saldo — o pedido nasce com a flag
    // `aguardando_estoque`, decisão do Davi) e gera a ordem de produção
    // automaticamente. O título a receber NÃO nasce mais aqui: ele nasce
    // do doc. saída, emitido quando o operador autoriza o comprovante
    // (ver `validateReceipt`). O usuário é "sistema" (sem login): o
    // createOrder só usa `company_id` dele, e `task_activities.user_id`
    // aceita NULL.
    const systemUser = { id: null, company_id: companyId };
    const order = await PedidosService.createOrder(systemUser, {
      title: `Pedido Autoatendimento - ${customerName}`,
      description: payload.notes || "",
      priority: "normal",
      cliente: customerName,
      customer_name: customerName,
      items,
      // Sem defaults de chocolate (reconciliação): `sabor`, `tipo_casca`
      // e `qtd_casca` são opcionais e só fazem sentido para produto
      // chocolate — o pedido público não os inventa; PedidosService
      // grava NULL quando não vêm (ver pedidos/service.js, createOrder).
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

    emitAutoatendimento("autoatendimento:new", {
      order_id: order.id,
      customer_name: customerName,
      total: order.valor_total,
      created_at: new Date().toISOString(),
    });

    return {
      ok: true,
      order_id: order.id,
      total: order.valor_total,
      aguardando_estoque: Boolean(order.aguardando_estoque),
    };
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

    emitAutoatendimento("autoatendimento:payment", {
      receipt_id: receipt.id,
      order_id: payload.order_id,
      status: "PENDENTE",
      created_at: new Date().toISOString(),
    });
    return receipt;
  },

  /**
   * Acompanhamento do pedido pelo cliente (fechamento estilo Mercado Livre
   * sem gateway — passo 8).
   *
   * Consulta pública por número do pedido + telefone do cliente: o pedido
   * só é devolvido quando o telefone (só dígitos) bate com o cliente do
   * pedido — sem isso, qualquer pessoa com o número do pedido veria o
   * pedido de outro cliente. Não há pagamento processado aqui: o PIX +
   * comprovante continua sendo o meio de pagamento, e o retorno deixa
   * claro em que etapa o pedido está (pagamento, produção, saída).
   */
  async trackOrder({ pedido_id, telefone }) {
    const company = await AutoAtendimentoRepository.firstCompany();
    const companyId = company ? company.id : null;
    const orderId = Number(pedido_id || 0);
    const phoneDigits = onlyDigits(telefone);
    if (!orderId || !phoneDigits) {
      throw Object.assign(
        new Error("Informe o número do pedido e o telefone."),
        { statusCode: 400 },
      );
    }
    const order = company
      ? await AutoAtendimentoRepository.findPublicOrder(orderId, company.id)
      : null;
    if (!order) {
      throw Object.assign(new Error("Pedido não encontrado."), { statusCode: 404 });
    }
    // O cliente é o do pedido (customer_id), não uma busca por telefone:
    // o telefone digitado pode vir com ou sem formatação, e a busca por
    // LIKE do cadastro não casaria os dígitos. Compara só os dígitos.
    const full = await AutoAtendimentoRepository.findOrder(orderId, companyId);
    const customer = full
      ? await AutoAtendimentoRepository.findCustomerById(
          full.customer_id,
          companyId,
        )
      : null;
    if (
      !full ||
      !customer ||
      onlyDigits(customer.phone) !== phoneDigits ||
      Number(full.customer_id) !== Number(customer.id)
    ) {
      throw Object.assign(new Error("Pedido não encontrado."), { statusCode: 404 });
    }

    const items = await AutoAtendimentoRepository.itemsForOrder(orderId);
    const receipts = await AutoAtendimentoRepository.receiptsForOrder(orderId);
    const saida = await AutoAtendimentoRepository.documentoSaidaForPedido(
      orderId,
      companyId,
    );
    const latestReceipt = receipts && receipts.length ? receipts[0] : null;
    const receiptStatus = latestReceipt
      ? String(latestReceipt.status || "").toUpperCase()
      : null;

    // Etapa visível ao cliente (ordem do fluxo real do pedido).
    let etapa = "aguardando_pagamento";
    let etapaDescricao =
      "Pedido recebido. Faça o pagamento por PIX e envie o comprovante.";
    if (saida) {
      etapa = "saiu_para_entrega";
      etapaDescricao =
        "Pagamento confirmado e pedido faturado (doc. de saída emitido).";
    } else if (receiptStatus === "AUTORIZADO") {
      etapa = "pagamento_confirmado_em_producao";
      etapaDescricao =
        "Pagamento confirmado. Seu pedido está em produção.";
    } else if (receiptStatus === "PENDENTE") {
      etapa = "comprovante_em_validacao";
      etapaDescricao =
        "Comprovante recebido e aguardando validação da loja.";
    } else if (receiptStatus === "RECHAZADO") {
      etapa = "comprovante_rejeitado";
      etapaDescricao =
        "O comprovante não foi aceito. Envie um novo comprovante ou fale com a loja.";
    }

    return {
      pedido_id: orderId,
      cliente: full.cliente || full.customer_name || customer.name || "",
      status_pagamento: full.status_pagamento || "Pendente",
      valor_total: Number(full.valor_total || 0),
      criado_em: full.created_at || null,
      previsao_entrega: full.due_date || null,
      aguardando_estoque: Boolean(full.aguardando_estoque),
      etapa,
      etapa_descricao: etapaDescricao,
      comprovante_status: receiptStatus,
      documento_saida: saida
        ? { id: saida.id, status: saida.status, emitido_em: saida.created_at || null }
        : null,
      itens: (items || []).map((item) => ({
        product_id: item.product_id,
        product_name: item.product_name,
        quantity: Number(item.quantity || 0),
        price: Number(item.price || 0),
        subtotal: Number(item.subtotal || 0),
      })),
    };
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

    // Comprovante AUTORIZADO = pagamento confirmado. Ordem do passo 8:
    //   1. emite o doc. saída (converte reserva → saída no estoque e cria
    //      o título a receber — o financeiro nasce da saída, não do pedido);
    //   2. registra o recebimento (PAGO) sobre esse título.
    // Sem reserva suficiente a saída fica pendente (`saida_pendente`) e a
    // baixa não acontece — não há título para baixar antes da saída.
    let documentoSaida = null;
    let saidaPendente = null;
    let baixa = null;
    if (finalStatus === "AUTORIZADO") {
      try {
        documentoSaida = await emitirSaidaDoPedido(user, receipt.order_id);
      } catch (err) {
        saidaPendente = { motivo: err.message || "Saída não emitida." };
        console.error(
          `[AutoAtendimento] Comprovante #${id} autorizado, mas a saída do pedido #${receipt.order_id} ficou pendente:`,
          err.message,
        );
      }
      if (documentoSaida) {
        baixa = await FinanceiroService.processaBaixaReceber({
          companyId: user.company_id || null,
          pedidoId: receipt.order_id,
          origem: "autoatendimento",
        });
      }
    }

    emitAutoatendimento("autoatendimento:receipt-validated", {
      receipt_id: id,
      order_id: receipt.order_id,
      status: finalStatus,
    });
    return {
      ...receipt,
      documento_saida: documentoSaida,
      saida_sem_producao: Boolean(
        documentoSaida && documentoSaida.sem_ordem_producao,
      ),
      saida_pendente: saidaPendente,
      baixa,
    };
  },

  /**
   * Atalho manual do operador ("marcar como pago" na tela de
   * autoatendimento) — roteado pelo MESMO caminho do comprovante
   * autorizado (`validateReceipt`): emite o doc. saída (que cria o
   * título a receber) e registra a baixa sobre ele. Antes, este método
   * só marcava o pedido como "Pago" e tentava a baixa por referência —
   * sem saída emitida não havia título, então o pedido ficava "Pago"
   * sem nenhum registro financeiro (inconsistente com o novo fluxo).
   *
   * Como no `validateReceipt`, a saída pode ficar pendente (ex.: pedido
   * aguardando estoque): nesse caso o pedido ainda é marcado como pago
   * — é uma ação manual explícita do operador — mas a resposta traz
   * `saida_pendente` com o motivo, para a saída ser emitida depois;
   * sem saída não há título e não há baixa. A alternativa estrita
   * (recusar a marcação enquanto a saída não sai) fica para decisão
   * do Davi — ver PR #1.
   */
  async markOrderPaid(user, id) {
    const raw = await AutoAtendimentoRepository.findOrder(id, user.company_id || null);
    if (!raw) {
      throw Object.assign(new Error("Pedido n?o encontrado."), { statusCode: 404 });
    }

    // 1. Emite o doc. saída (converte reserva → saída no estoque e cria
    //    o título a receber). Mesmo fallback do validateReceipt: sem
    //    produção finalizada, emite com `sem_ordem_producao` e a decisão
    //    registrada — aqui, a decisão é do operador ao marcar como pago.
    let documentoSaida = null;
    let saidaPendente = null;
    let baixa = null;
    try {
      documentoSaida = await emitirSaidaDoPedido(user, id);
    } catch (err) {
      saidaPendente = { motivo: err.message || "Saída não emitida." };
      console.error(
        `[AutoAtendimento] Pedido #${id} marcado como pago, mas a saída ficou pendente:`,
        err.message,
      );
    }
    if (documentoSaida) {
      baixa = await FinanceiroService.processaBaixaReceber({
        companyId: user.company_id || null,
        pedidoId: id,
        origem: "autoatendimento",
      });
    }

    // 2. Marca o pedido como pago (ação manual do operador).
    const updated = await AutoAtendimentoRepository.updateOrderPayment(id, {
      status_pagamento: "Pago",
      paid_at: new Date(),
      company_id: user.company_id || null,
    });
    emitAutoatendimento("autoatendimento:payment", {
      order_id: id,
      status: "AUTORIZADO",
    });
    return {
      ...updated,
      documento_saida: documentoSaida,
      saida_sem_producao: Boolean(
        documentoSaida && documentoSaida.sem_ordem_producao,
      ),
      saida_pendente: saidaPendente,
      baixa,
    };
  },

  async summary(user) {
    return AutoAtendimentoRepository.summary(user.company_id || null);
  },
};

module.exports = AutoAtendimentoService;
