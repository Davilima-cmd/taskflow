const PedidosRepository = require("./repository");
// Financeiro: só cancelReceivableForOrder fica neste módulo. O título
// a receber NÃO nasce mais do pedido: syncReceivableFromOrder foi
// removido de createOrder/updateOrder/moveOrder — o financeiro nasce do
// doc. saída (server/modules/documentos_saida/service.js chama
// syncReceivableFromOrder na emissão). A chamada do autoatendimento
// também foi removida no Passo 8: lá, o título nasce da saída emitida
// quando o operador autoriza o comprovante (validateReceipt), não da
// criação do pedido público.
const FinanceiroService = require("../financeiro/service");
const EstoqueService = require("../estoque/service");
const EstoqueRepository = require("../estoque/repository");
const IndustriaService = require("../industria/service");

function normalizePedidoPayload(payload = {}) {
  const title = payload.title ? String(payload.title).trim() : "Pedido";
  const customerName = payload.customer_name
    ? String(payload.customer_name).trim()
    : payload.cliente
      ? String(payload.cliente).trim()
      : "";

  return {
    title,
    customer_name: customerName,
    cliente: customerName,
    quantidade: Number(payload.quantidade ?? payload.qty ?? 1),
    valor_unitario: Number(payload.valor_unitario ?? payload.price ?? 0),
    valor_total: Number(payload.valor_total ?? payload.total ?? 0),
    status_pagamento: String(payload.status_pagamento || "PENDENTE")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, " ") || "PENDENTE",
    due_date: payload.due_date || payload.data_vencimento || null,
    priority: payload.priority || "normal",
    description: payload.description || "",
    source: payload.source || "interno",
  };
}

function buildResumoPedido({ total = 0, pagos = 0, pendentes = 0, atrasados = 0 } = {}) {
  return {
    total: Number(total || 0),
    pagos: Number(pagos || 0),
    pendentes: Number(pendentes || 0),
    atrasados: Number(atrasados || 0),
    em_aberto: Number((pendentes || 0) + (atrasados || 0)),
  };
}

/**
 * Reserva de estoque do pedido (fluxo pedido → estoque).
 *
 * - Reserva PARCIAL por item: reserva min(disponível, quantidade pedida).
 *   É a forma coerente com o domínio (domain.applyMovement só aceita
 *   reserva <= físico): reservar menos que o pedido é sempre válido, e o
 *   livro de movimentos registra exatamente quanto foi reservado, de modo
 *   que o gatilho de reavaliação completa o restante quando entrar estoque.
 * - Itens sem product_id não passam pelo estoque (ex.: item avulso) e não
 *   contam como descoberta de saldo.
 * - Falha na reserva de um item (ex.: corrida com outro pedido) nunca
 *   impede a criação do pedido: o item fica descoberto e o pedido nasce
 *   com a flag aguardando_estoque (decisão Davi, 2026-12-09).
 *
 * Limite conhecido: a reserva roda na transação própria de cada movimento
 * (EstoqueService.registrarMovimento), não na mesma transação da criação
 * do pedido — PedidosRepository e EstoqueRepository não têm encadeamento
 * de transação (ver relatório do lote). A falha degrada para
 * "aguardando estoque" em vez de quebrar a criação.
 */
function isCanceladoStatus(statusPagamento) {
  return String(statusPagamento || "").toLowerCase().includes("cancel");
}

/** Depósito com maior saldo disponível do produto (ou null sem saldo). */
async function escolherArmazemParaReserva(companyId, produtoId) {
  const saldos = await EstoqueRepository.listSaldos(companyId, {
    produto_id: produtoId,
  });
  let melhor = null;
  for (const saldo of saldos) {
    const disponivel = Number(saldo.available_quantity ?? 0);
    if (disponivel > 0 && (!melhor || disponivel > melhor.disponivel)) {
      melhor = { armazem_id: saldo.armazem_id, disponivel };
    }
  }
  return melhor;
}

/**
 * Tenta reservar o restante de cada item (quantidade pedida − já reservado
 * no livro de movimentos). Retorna por item quanto foi reservado agora e
 * se o pedido ficou totalmente coberto.
 */
async function reservarItensPedido(user, taskId, companyId, items, reservasAtuais = []) {
  const reservadoPorProduto = new Map();
  for (const reserva of reservasAtuais) {
    const atual = reservadoPorProduto.get(Number(reserva.product_id)) || 0;
    reservadoPorProduto.set(
      Number(reserva.product_id),
      atual + Number(reserva.reservado || 0),
    );
  }

  const resultado = [];
  let totalmenteCoberto = true;

  for (const item of Array.isArray(items) ? items : []) {
    const produtoId = Number(item.product_id || item.produto_id || 0) || null;
    const quantidade = Math.max(parseInt(item.quantity || "1", 10), 1);
    if (!produtoId) {
      resultado.push({ product_id: null, quantidade, reservado: 0, exige_estoque: false });
      continue;
    }
    const jaReservado = reservadoPorProduto.get(produtoId) || 0;
    const restante = Math.max(quantidade - jaReservado, 0);
    let reservadoAgora = 0;
    if (restante > 0) {
      const armazem = await escolherArmazemParaReserva(companyId, produtoId);
      const aReservar = armazem ? Math.min(armazem.disponivel, restante) : 0;
      if (aReservar > 0) {
        try {
          await EstoqueService.registrarMovimento(user, {
            tipo: "reserva",
            produto_id: produtoId,
            armazem_id: armazem.armazem_id,
            quantidade: aReservar,
            origem_tipo: "pedido",
            origem_id: taskId,
            observacao: `Reserva pedido #${taskId}`,
          });
          reservadoAgora = aReservar;
        } catch (err) {
          console.error(
            `[Pedidos] Falha ao reservar produto ${produtoId} do pedido #${taskId}:`,
            err.message,
          );
        }
      }
    }
    if (jaReservado + reservadoAgora < quantidade) totalmenteCoberto = false;
    resultado.push({ product_id: produtoId, quantidade, reservado: reservadoAgora, exige_estoque: true });
  }

  return { itens: resultado, totalmenteCoberto };
}

/**
 * Reverte as reservas de um pedido (cancelamento/devolução): registra
 * movimento `cancelamento` por (produto, depósito) com a quantidade que o
 * livro de movimentos indica como reservada. Não falha o fluxo chamador:
 * cada reversão é tentada e o erro é logado. Reutilizável pelo futuro
 * caminho de devolução (doc. saída).
 */
async function reverterReservasPedido(user, taskId, companyId) {
  const reservas = await PedidosRepository.reservasPorPedido(taskId, companyId);
  const revertidos = [];
  for (const reserva of reservas) {
    const quantidade = Number(reserva.reservado || 0);
    if (!(quantidade > 0)) continue;
    try {
      await EstoqueService.registrarMovimento(user, {
        tipo: "cancelamento",
        produto_id: reserva.product_id,
        armazem_id: reserva.armazem_id,
        quantidade,
        origem_tipo: "pedido",
        origem_id: taskId,
        observacao: `Cancelamento de reserva pedido #${taskId}`,
      });
      revertidos.push({
        product_id: reserva.product_id,
        armazem_id: reserva.armazem_id,
        quantidade,
      });
    } catch (err) {
      console.error(
        `[Pedidos] Falha ao reverter reserva do produto ${reserva.product_id} do pedido #${taskId}:`,
        err.message,
      );
    }
  }
  return revertidos;
}

const PedidosService = {
  // Removido na reconciliação: `resolveFinancialStatus` duplicava
  // `resolveStatus` (financeiro/service.js) com regra divergente —
  // marcava PAGO por "concluído/entregue" ou nome de coluna do kanban.
  // Entrega/conclusão NÃO é pagamento: PAGO só existe por recebimento
  // registrado (ver financeiro/service.js, `resolveStatus`). Quem
  // precisava do status financeiro de um pedido usava o financeiro.
  async summary(user, filters = {}) {
    // Os filtros NÃO alimentam o resumo (o bug antigo): o resumo é
    // calculado no banco. O parâmetro fica por compatibilidade.
    void filters;
    const counts = await PedidosRepository.summary(user.company_id || null);
    return buildResumoPedido(counts);
  },

  async getBoard(user) {
    const companyId = user.company_id || null;
    const board = await PedidosRepository.boardFor(companyId);
    if (!board) {
      throw Object.assign(new Error("Nenhum quadro encontrado."), {
        statusCode: 404,
      });
    }
    const cols = await PedidosRepository.columnsFor(board.id, companyId);
    const tasks = await PedidosRepository.tasksFor(board.id, companyId);
    const columns = cols.map((col) => ({
      ...col,
      tasks: tasks.filter((t) => Number(t.column_id) === Number(col.id)),
    }));
    return { board, columns };
  },

  async listOrders(user, filters = {}) {
    const companyId = user.company_id || null;
    return PedidosRepository.listAll(companyId, filters);
  },

  async getOrder(user, id) {
    const companyId = user.company_id || null;
    const task = await PedidosRepository.findTask(id, companyId);
    if (!task) {
      throw Object.assign(new Error("Pedido não encontrado."), {
        statusCode: 404,
      });
    }
    const items = await PedidosRepository.itemsForTask(id, companyId);
    const activities = await PedidosRepository.activitiesForTask(id, companyId);
    const subtasks = await PedidosRepository.subtasksForTask(id);
    return { ...task, items, activities, subtasks };
  },

  async createOrder(user, payload) {
    const companyId = user.company_id || null;
    const board = await PedidosRepository.boardFor(companyId);
    if (!board) {
      throw Object.assign(new Error("Nenhum quadro encontrado."), {
        statusCode: 404,
      });
    }

    let columnId = payload.column_id || null;
    if (!columnId) {
      const cols = await PedidosRepository.columnsFor(board.id, companyId);
      columnId = cols.length ? cols[0].id : null;
    }
    if (!columnId) {
      throw Object.assign(
        new Error("Nenhuma coluna disponível para o pedido."),
        { statusCode: 400 },
      );
    }

    const maxPos = await PedidosRepository.maxPosition(board.id);
    const items = Array.isArray(payload.items) ? payload.items : [];
    const subtotalItems = items.reduce((acc, it) => {
      const q = Math.max(parseInt(it.quantity || "1", 10), 1);
      const p = parseFloat(it.price || it.valor_unitario || 0) || 0;
      return acc + q * p;
    }, 0);
    const valorTotal =
      payload.valor_total !== undefined && payload.valor_total !== ""
        ? parseFloat(payload.valor_total) || 0
        : subtotalItems;

    const task = await PedidosRepository.createTask({
      board_id: board.id,
      column_id: columnId,
      title: String(payload.title || "").trim() || "Pedido",
      description: payload.description || "",
      priority: payload.priority || "normal",
      due_date: payload.due_date || null,
      assignee_id: payload.assignee_id || payload.assigned_to || null,
      position: maxPos + 1,
      company_id: companyId,
      product_id: payload.product_id || null,
      cliente: payload.cliente || payload.customer_name || "",
      // Campos de chocolate (Passo 9): opcionais, sem defaults. Antes,
      // todo pedido nascia carimbado como chocolate (`sabor: "Outro"`,
      // `tipo_casca: "Preto"`, `qtd_casca: 1`) mesmo quando o produto não
      // era chocolate — e o `tipo` do produto (Passo 4) é o que diz se
      // esses campos fazem sentido. NULL = não informado / não aplicável;
      // o validador já aceita nulo e o kanban exibe vazio (ver Board.jsx).
      sabor: payload.sabor || null,
      tamanho: payload.tamanho || "",
      tipo_casca: payload.tipo_casca || null,
      qtd_casca:
        payload.qtd_casca !== undefined &&
        payload.qtd_casca !== null &&
        payload.qtd_casca !== "" &&
        !Number.isNaN(parseInt(payload.qtd_casca, 10))
          ? parseInt(payload.qtd_casca, 10)
          : null,
      quantidade: parseInt(payload.quantidade || "1", 10) || 1,
      valor_unitario:
        parseFloat(payload.valor_unitario || payload.price || 0) || 0,
      valor_total: valorTotal,
      status_pagamento: payload.status_pagamento || "Pendente",
      forma_pagamento: payload.forma_pagamento || "",
      vendedor: payload.vendedor || "",
      customer_id: payload.customer_id || null,
      seller_id: payload.seller_id || null,
      source: payload.source || "interno",
      aguardando_estoque: 0,
    });

    if (items.length) {
      await PedidosRepository.insertOrderItems(task.id, items, companyId);
    }

    await PedidosRepository.createActivity(
      task.id,
      user.id,
      "Pedido criado" + (payload.customer_name ? ` para ${payload.customer_name}` : ""),
    );

    // Reserva de estoque por item (parcial quando não há saldo suficiente).
    // O pedido é criado mesmo sem estoque (decisão Davi, 2026-12-09) e nasce
    // com a flag aguardando_estoque quando algum item não ficou coberto.
    try {
      const reserva = await reservarItensPedido(user, task.id, companyId, items);
      if (!reserva.totalmenteCoberto) {
        await PedidosRepository.setAguardandoEstoque(task.id, companyId, true);
        await PedidosRepository.createActivity(
          task.id,
          user.id,
          "Pedido aguardando estoque (saldo insuficiente para reserva total)",
        );
      }
    } catch (err) {
      console.error(
        `[Pedidos] Falha ao reservar estoque do pedido #${task.id}:`,
        err.message,
      );
      await PedidosRepository.setAguardandoEstoque(task.id, companyId, true);
    }

    // Ordem de produção (Indústria, passo 3): uma ordem por item com
    // produto — o orçamento convertido passa por aqui e também gera a
    // ordem. Nunca falha a criação do pedido: a geração é best-effort
    // e o erro só é logado (ver gerarOrdensParaPedido).
    try {
      await IndustriaService.gerarOrdensParaPedido(user, task, items);
    } catch (err) {
      console.error(
        `[Pedidos] Falha ao gerar ordens de produção do pedido #${task.id}:`,
        err.message,
      );
    }

    return PedidosRepository.findTask(task.id, companyId);
  },

  async updateOrder(user, id, payload) {
    const companyId = user.company_id || null;
    const current = await PedidosRepository.findTask(id, companyId);
    if (!current) {
      throw Object.assign(new Error("Pedido não encontrado."), {
        statusCode: 404,
      });
    }

    const items = Array.isArray(payload.items) ? payload.items : null;
    if (items) {
      const subtotalItems = items.reduce((acc, it) => {
        const q = Math.max(parseInt(it.quantity || "1", 10), 1);
        const p = parseFloat(it.price || 0) || 0;
        return acc + q * p;
      }, 0);
      if (payload.valor_total === undefined || payload.valor_total === "") {
        payload.valor_total = subtotalItems || current.valor_total;
      }
    }

    const updated = await PedidosRepository.updateTask(id, companyId, {
      ...payload,
      company_id: companyId,
    });

    if (items) {
      await PedidosRepository.replaceOrderItems(id, items, companyId);
    }

    // Cancelamento via status_pagamento ("Cancelado") reverte as reservas.
    // A troca de itens não re-reserva: reconciliação de itens fica para
    // um próximo passo (ver relatório do lote).
    if (
      payload.status_pagamento &&
      isCanceladoStatus(payload.status_pagamento) &&
      !isCanceladoStatus(current.status_pagamento)
    ) {
      await reverterReservasPedido(user, id, companyId);
      await PedidosRepository.setAguardandoEstoque(id, companyId, false);
      await PedidosRepository.createActivity(
        id,
        user.id,
        "Pedido cancelado — reservas de estoque revertidas",
      );
    }

    await PedidosRepository.createActivity(
      id,
      user.id,
      payload.title ? `Pedido atualizado: ${payload.title}` : "Pedido atualizado",
    );


    return PedidosRepository.findTask(id, companyId);
  },

  async deleteOrder(user, id) {
    const companyId = user.company_id || null;
    const current = await PedidosRepository.findTask(id, companyId);
    if (!current) {
      throw Object.assign(new Error("Pedido não encontrado."), {
        statusCode: 404,
      });
    }
    await reverterReservasPedido(user, id, companyId);
    await PedidosRepository.deleteTask(id, companyId);
    await PedidosRepository.deleteOrderItems(id);
    await FinanceiroService.cancelReceivableForOrder(current, companyId);
    return { ok: true, message: "Pedido eliminado." };
  },

  async moveOrder(user, id, columnId) {
    const companyId = user.company_id || null;
    const current = await PedidosRepository.findTask(id, companyId);
    if (!current) {
      throw Object.assign(new Error("Pedido não encontrado."), {
        statusCode: 404,
      });
    }
    await PedidosRepository.moveTask(id, columnId, companyId);
    const moved = await PedidosRepository.findTask(id, companyId);
    const cols = await PedidosRepository.columnsFor(current.board_id, companyId);
    const destino = cols.find((col) => Number(col.id) === Number(columnId));
    if (destino && isCanceladoStatus(destino.name)) {
      await reverterReservasPedido(user, id, companyId);
      await PedidosRepository.setAguardandoEstoque(id, companyId, false);
      await PedidosRepository.createActivity(
        id,
        user.id,
        "Pedido cancelado — reservas de estoque revertidas",
      );
    }
    return moved;
  },

  /**
   * Gatilho mínimo de saída de "aguardando estoque": reavalia os pedidos
   * com a flag ligada e tenta reservar o restante de cada item. O pedido
   * só sai de "aguardando estoque" quando TODOS os itens com produto ficam
   * totalmente cobertos; cobertura parcial acumula a reserva e o pedido
   * continua aguardando. Chamado pelo listener de entrada de estoque
   * (ver _eventListeners.js). Nunca lança: falha por pedido é logada e o
   * próximo pedido é avaliado.
   */
  async reavaliarPedidosAguardandoEstoque(companyId, produtoId = null) {
    const usuarioSistema = { company_id: companyId, id: null };
    const pedidos = await PedidosRepository.listAguardandoEstoque(companyId);
    let liberados = 0;
    for (const pedido of pedidos) {
      try {
        const items = await PedidosRepository.itemsForTask(pedido.id, companyId);
        if (produtoId) {
          const temProduto = items.some(
            (it) => Number(it.product_id) === Number(produtoId),
          );
          if (!temProduto) continue;
        }
        const reservasAtuais = await PedidosRepository.reservasPorPedido(
          pedido.id,
          companyId,
        );
        const reserva = await reservarItensPedido(
          usuarioSistema,
          pedido.id,
          companyId,
          items,
          reservasAtuais,
        );
        if (reserva.totalmenteCoberto) {
          await PedidosRepository.setAguardandoEstoque(pedido.id, companyId, false);
          await PedidosRepository.createActivity(
            pedido.id,
            null,
            "Estoque reposto — pedido liberado (reservas completas)",
          );
          liberados += 1;
        }
      } catch (err) {
        console.error(
          `[Pedidos] Falha ao reavaliar pedido #${pedido.id}:`,
          err.message,
        );
      }
    }
    return { avaliados: pedidos.length, liberados };
  },

  async addSubtasks(user, taskId, title) {
    const companyId = user.company_id || null;
    const task = await PedidosRepository.findTask(taskId, companyId);
    if (!task) {
      throw Object.assign(new Error("Pedido não encontrado."), {
        statusCode: 404,
      });
    }
    const maxPos = await PedidosRepository.maxSubtaskPosition(taskId);
    return PedidosRepository.createSubtask(taskId, title, maxPos + 1, companyId);
  },

  async toggleSubtask(user, subtaskId, isCompleted) {
    const companyId = user.company_id || null;
    const existing = await PedidosRepository.findSubtask(subtaskId, companyId);
    if (!existing) {
      throw Object.assign(new Error("Subtarefa não encontrada."), {
        statusCode: 404,
      });
    }
    return PedidosRepository.toggleSubtask(subtaskId, isCompleted, companyId);
  },

  async deleteSubtask(user, subtaskId) {
    const companyId = user.company_id || null;
    const existing = await PedidosRepository.findSubtask(subtaskId, companyId);
    if (!existing) {
      throw Object.assign(new Error("Subtarefa não encontrada."), {
        statusCode: 404,
      });
    }
    const deleted = await PedidosRepository.deleteSubtask(subtaskId, companyId);
    return { ok: deleted };
  },
};

async function dbQuerySubtasks(taskId, companyId = null) {
  return PedidosRepository.subtasksForTask(taskId, companyId);
}

module.exports = {
  ...PedidosService,
  normalizePedidoPayload,
  buildResumoPedido,
  reverterReservasPedido,
  reavaliarPedidosAguardandoEstoque: PedidosService.reavaliarPedidosAguardandoEstoque,
};

