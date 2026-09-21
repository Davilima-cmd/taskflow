const PedidosRepository = require("./repository");
const FinanceiroService = require("../financeiro/service");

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

const PedidosService = {
  resolveFinancialStatus(task = {}) {
    const pag = String(task.status_pagamento || "").toLowerCase();
    const col = String(task.column_name || task.column_id || "").toLowerCase();
    if (pag.includes("cancel")) return "CANCELADO";
    const isPaid =
      pag.includes("pago") ||
      pag.includes("conclu") ||
      pag.includes("entregue") ||
      col.includes("conclu");
    if (isPaid) return "PAGO";
    if (task.due_date) {
      const due = new Date(task.due_date);
      if (!Number.isNaN(due.getTime()) && due < new Date()) {
        return "ATRASADO";
      }
    }
    return "PENDENTE";
  },

  summary(user, filters = {}) {
    return buildResumoPedido({
      total: Number(filters.total || 0),
      pagos: Number(filters.pagos || 0),
      pendentes: Number(filters.pendentes || 0),
      atrasados: Number(filters.atrasados || 0),
    });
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
    const subtasks = await dbQuerySubtasks(id, companyId);
    return { ...task, items, activities, subtasks };
  },

  async createOrder(user, payload) {
    const companyId = user.company_id || null;
    const board = await PedidosRepository.boardFor(companyId);
    if (!board) {
      throw Object.assign(new Error("Nenhum quadro configurado."), {
        statusCode: 500,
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
      sabor: payload.sabor || "Outro",
      tamanho: payload.tamanho || "",
      tipo_casca: payload.tipo_casca || "Preto",
      qtd_casca: parseInt(payload.qtd_casca || "1", 10) || 1,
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
    });

    if (items.length) {
      await PedidosRepository.insertOrderItems(task.id, items, companyId);
    }

    await PedidosRepository.createActivity(
      task.id,
      user.id,
      "Pedido criado" +
        (payload.customer_name ? ` para ${payload.customer_name}` : ""),
    );

    await FinanceiroService.syncReceivableFromOrder(task, companyId);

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

    const updated = await PedidosRepository.updateTask(id, {
      ...payload,
      company_id: companyId,
    });

    if (items) {
      await PedidosRepository.replaceOrderItems(id, items, companyId);
    }

    await PedidosRepository.createActivity(
      id,
      user.id,
      payload.title
        ? `Pedido atualizado: ${payload.title}`
        : "Pedido atualizado",
    );

    await FinanceiroService.syncReceivableFromOrder(updated, companyId);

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
    await FinanceiroService.syncReceivableFromOrder(moved, companyId);
    return moved;
  },

  async addSubtasks(user, taskId, title) {
    const companyId = user.company_id || null;
    const task = await PedidosRepository.findTask(taskId, companyId);
    if (!task) {
      throw Object.assign(new Error("Pedido não encontrado."), {
        statusCode: 404,
      });
    }
    const maxPos = await PedidosRepository.maxSubtaskPosition(taskId, companyId);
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
  resolveFinancialStatus: PedidosService.resolveFinancialStatus,
};
