/**
 * Fakes compartilhados pelos testes de fluxo do lote 1.
 *
 * NÃO é um arquivo de teste (não termina em `.test.js`): só dá suporte
 * aos testes de fluxo. Tudo aqui é memória — nenhum acesso a banco real.
 *
 * - `createLedger()`: livro de estoque em memória. `registrarMovimento`
 *   aplica as regras de `server/modules/estoque/domain.js`
 *   (`applyMovement`) sobre saldos em memória, então o fluxo de reserva /
 *   baixa é exercitado com as travas reais do domínio.
 * - `createPedidosFake(ledger)`: repositório de pedidos em memória
 *   (tasks, itens, atividades, flag `aguardando_estoque`) com
 *   `reservasPorPedido` lido do livro de movimentos, como o SQL real.
 * - `patchAll(objeto, stubs)`: troca métodos do objeto por stubs e
 *   devolve uma função que restaura os originais.
 * - `flush(ms)`: espera os listeners assíncronos do EventBus terminarem.
 */

const { applyMovement, computeAvailable } = require("../server/modules/estoque/domain");
const EstoqueService = require("../server/modules/estoque/service");
const EstoqueRepository = require("../server/modules/estoque/repository");
const PedidosRepository = require("../server/modules/pedidos/repository");

function createLedger() {
  const saldos = new Map();
  const movements = [];
  let nextId = 1;

  const chave = (produtoId, armazemId) =>
    `${Number(produtoId)}:${Number(armazemId)}`;

  function saldoDe(produtoId, armazemId) {
    const atual = saldos.get(chave(produtoId, armazemId));
    return atual
      ? { quantity: atual.quantity, reserved_quantity: atual.reserved_quantity }
      : { quantity: 0, reserved_quantity: 0 };
  }

  function setSaldo(produtoId, armazemId, quantity, reservedQuantity = 0) {
    saldos.set(chave(produtoId, armazemId), {
      quantity: Number(quantity),
      reserved_quantity: Number(reservedQuantity),
    });
  }

  function listSaldos(produtoId) {
    const rows = [];
    for (const [key, saldo] of saldos.entries()) {
      const [produto, armazem] = key.split(":").map(Number);
      if (produtoId !== undefined && produto !== Number(produtoId)) continue;
      rows.push({
        produto_id: produto,
        armazem_id: armazem,
        quantity: saldo.quantity,
        reserved_quantity: saldo.reserved_quantity,
        available_quantity: computeAvailable(
          saldo.quantity,
          saldo.reserved_quantity,
        ),
      });
    }
    return rows;
  }

  async function registrarMovimento(user, payload = {}) {
    const tipo = String(payload.tipo || "").trim().toLowerCase();
    const produtoId = Number(payload.produto_id);
    const armazemId = Number(payload.armazem_id);
    const atual = saldoDe(produtoId, armazemId);
    const proximo = applyMovement({
      tipo,
      quantidade: payload.quantidade,
      quantity: atual.quantity,
      reserved_quantity: atual.reserved_quantity,
    });
    saldos.set(chave(produtoId, armazemId), {
      quantity: proximo.quantity,
      reserved_quantity: proximo.reserved_quantity,
    });
    const movimento = {
      id: nextId++,
      tipo,
      produto_id: produtoId,
      armazem_id: armazemId,
      quantidade: Number(payload.quantidade),
      origem_tipo: payload.origem_tipo || "manual",
      origem_id: payload.origem_id ?? null,
      observacao: payload.observacao || null,
    };
    movements.push(movimento);
    return { movimento, saldo: proximo };
  }

  // Reservas líquidas (reserva − cancelamento) por (produto, depósito)
  // de um pedido — espelha PedidosRepository.reservasPorPedido (SQL).
  function reservasPorPedido(taskId) {
    const porChave = new Map();
    for (const movimento of movements) {
      if (movimento.origem_tipo !== "pedido") continue;
      if (Number(movimento.origem_id) !== Number(taskId)) continue;
      if (movimento.tipo !== "reserva" && movimento.tipo !== "cancelamento") {
        continue;
      }
      const key = chave(movimento.produto_id, movimento.armazem_id);
      const atual = porChave.get(key) || {
        product_id: movimento.produto_id,
        armazem_id: movimento.armazem_id,
        reservado: 0,
      };
      atual.reservado +=
        movimento.tipo === "reserva"
          ? movimento.quantidade
          : -movimento.quantidade;
      porChave.set(key, atual);
    }
    return [...porChave.values()];
  }

  function reservadoDe(taskId, produtoId, armazemId = null) {
    return reservasPorPedido(taskId)
      .filter(
        (r) =>
          Number(r.product_id) === Number(produtoId) &&
          (armazemId === null || Number(r.armazem_id) === Number(armazemId)),
      )
      .reduce((acc, r) => acc + Number(r.reservado || 0), 0);
  }

  return {
    saldos,
    movements,
    saldoDe,
    setSaldo,
    listSaldos,
    registrarMovimento,
    reservasPorPedido,
    reservadoDe,
  };
}

function createPedidosFake(ledger, options = {}) {
  const tasks = new Map();
  const itemsByTask = new Map();
  const activities = [];
  let nextTaskId = options.firstTaskId || 100;
  let nextItemId = 1;
  const columns = options.columns || [
    { id: 10, name: "A fazer" },
    { id: 99, name: "Cancelado" },
  ];

  const fake = {
    tasks,
    itemsByTask,
    activities,
    columns,

    seed(task, items = []) {
      const seeded = {
        aguardando_estoque: 0,
        status_pagamento: "Pendente",
        ...task,
      };
      if (!seeded.id) seeded.id = nextTaskId++;
      tasks.set(seeded.id, seeded);
      itemsByTask.set(
        seeded.id,
        items.map((item) => ({ id: nextItemId++, ...item })),
      );
      return seeded;
    },

    async boardFor() {
      return { id: 1 };
    },

    async columnsFor() {
      return columns;
    },

    async maxPosition() {
      return 0;
    },

    async createTask(data) {
      const task = { id: nextTaskId++, ...data };
      tasks.set(task.id, task);
      return task;
    },

    async insertOrderItems(taskId, items) {
      itemsByTask.set(
        Number(taskId),
        (Array.isArray(items) ? items : []).map((item) => ({
          id: nextItemId++,
          ...item,
        })),
      );
    },

    async replaceOrderItems(taskId, items) {
      await fake.insertOrderItems(taskId, items);
    },

    async itemsForTask(taskId) {
      return (itemsByTask.get(Number(taskId)) || []).map((item) => ({
        ...item,
      }));
    },

    async findTask(id) {
      const task = tasks.get(Number(id));
      return task ? { ...task } : null;
    },

    async updateTask(id, companyId, data) {
      const task = tasks.get(Number(id));
      if (!task) return null;
      for (const [field, value] of Object.entries(data)) {
        if (value !== undefined) task[field] = value;
      }
      return { ...task };
    },

    async moveTask(id, columnId) {
      const task = tasks.get(Number(id));
      if (task) task.column_id = columnId;
    },

    async deleteTask(id) {
      return tasks.delete(Number(id));
    },

    async deleteOrderItems(taskId) {
      itemsByTask.delete(Number(taskId));
    },

    async setAguardandoEstoque(taskId, companyId, aguardando) {
      const task = tasks.get(Number(taskId));
      if (!task) return false;
      task.aguardando_estoque = aguardando ? 1 : 0;
      return true;
    },

    async listAguardandoEstoque() {
      return [...tasks.values()]
        .filter((task) => task.aguardando_estoque)
        .map((task) => ({ ...task }));
    },

    async reservasPorPedido(taskId) {
      return ledger.reservasPorPedido(taskId);
    },

    async createActivity(taskId, userId, actionText) {
      activities.push({ task_id: taskId, user_id: userId, action_text: actionText });
    },

    async activitiesForTask(taskId) {
      return activities
        .filter((a) => Number(a.task_id) === Number(taskId))
        .map((a) => ({ ...a }));
    },

    async subtasksForTask() {
      return [];
    },
  };

  function install() {
    const saved = [];
    const patch = (obj, name, fn) => {
      saved.push([obj, name, obj[name]]);
      obj[name] = fn;
    };

    patch(PedidosRepository, "boardFor", fake.boardFor);
    patch(PedidosRepository, "columnsFor", fake.columnsFor);
    patch(PedidosRepository, "maxPosition", fake.maxPosition);
    patch(PedidosRepository, "createTask", fake.createTask);
    patch(PedidosRepository, "insertOrderItems", fake.insertOrderItems);
    patch(PedidosRepository, "replaceOrderItems", fake.replaceOrderItems);
    patch(PedidosRepository, "itemsForTask", fake.itemsForTask);
    patch(PedidosRepository, "findTask", fake.findTask);
    patch(PedidosRepository, "updateTask", fake.updateTask);
    patch(PedidosRepository, "moveTask", fake.moveTask);
    patch(PedidosRepository, "deleteTask", fake.deleteTask);
    patch(PedidosRepository, "deleteOrderItems", fake.deleteOrderItems);
    patch(PedidosRepository, "setAguardandoEstoque", fake.setAguardandoEstoque);
    patch(PedidosRepository, "listAguardandoEstoque", fake.listAguardandoEstoque);
    patch(PedidosRepository, "reservasPorPedido", fake.reservasPorPedido);
    patch(PedidosRepository, "createActivity", fake.createActivity);
    patch(PedidosRepository, "activitiesForTask", fake.activitiesForTask);
    patch(PedidosRepository, "subtasksForTask", fake.subtasksForTask);
    patch(EstoqueService, "registrarMovimento", ledger.registrarMovimento);
    patch(
      EstoqueRepository,
      "listSaldos",
      async (companyId, filters = {}) => ledger.listSaldos(filters.produto_id),
    );

    return () => {
      for (const [obj, name, original] of saved.reverse()) {
        obj[name] = original;
      }
    };
  }

  return { ...fake, install };
}

/** Troca métodos de `target` por stubs; devolve a restauração. */
function patchAll(target, stubs) {
  const saved = Object.keys(stubs).map((name) => [target, name, target[name]]);
  Object.assign(target, stubs);
  return () => {
    for (const [obj, name, original] of saved) {
      obj[name] = original;
    }
  };
}

/** Espera os listeners assíncronos do EventBus terminarem. */
function flush(ms = 25) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = {
  createLedger,
  createPedidosFake,
  patchAll,
  flush,
};
