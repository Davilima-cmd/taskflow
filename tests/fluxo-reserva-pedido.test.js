/**
 * Testes de fluxo — reserva de estoque do pedido (lote 1, passo 1).
 *
 * Cobre `server/modules/pedidos/service.js` com repositório de pedidos e
 * movimento de estoque em memória (`./fluxo-fakes.js`): a reserva é
 * aplicada pelas regras reais do domínio de estoque, sem banco.
 *
 * Regras cobertas:
 * - disponibilidade (físico − reservado) decide quanto reservar;
 * - reserva parcial quando falta saldo; pedido nasce "aguardando estoque"
 *   (decisão Davi, 2026-12-09) em vez de não ser criado;
 * - reversão da reserva no cancelamento (update, mover para Cancelado,
 *   excluir) — sem duplicar a reversão;
 * - reavaliação libera o pedido quando o estoque chega (total ou parcial).
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { beforeEach, afterEach } = require("node:test");
const PedidosService = require("../server/modules/pedidos/service");
const EstoqueService = require("../server/modules/estoque/service");
const FinanceiroService = require("../server/modules/financeiro/service");
const {
  createLedger,
  createPedidosFake,
  createIndustriaFake,
  patchAll,
} = require("./fluxo-fakes");

const user = { id: 7, company_id: 1 };
const ARMAZEM = 1;
const PRODUTO = 11;

let ledger;
let pedidos;
let industria;
let restores;
let cancelReceivableCalls;

function criarPedido(itens, extra = {}) {
  return PedidosService.createOrder(user, {
    title: "Pedido teste",
    cliente: "Maria",
    items: itens,
    ...extra,
  });
}

beforeEach(() => {
  cancelReceivableCalls = [];
  ledger = createLedger();
  pedidos = createPedidosFake(ledger);
  industria = createIndustriaFake();
  restores = [
    pedidos.install(),
    // createOrder gera ordem de produção (passo 3): o repositório da
    // Indústria fica em memória como o de pedidos, sem banco.
    industria.install(),
    patchAll(FinanceiroService, {
      cancelReceivableForOrder: async (task, companyId) => {
        cancelReceivableCalls.push({ task, companyId });
        return null;
      },
    }),
  ];
});

afterEach(() => {
  while (restores.length) restores.pop()();
});

test("createOrder reserva o total quando há saldo e não marca aguardando estoque", async () => {
  ledger.setSaldo(PRODUTO, ARMAZEM, 10, 0);

  const pedido = await criarPedido([
    { product_id: PRODUTO, product_name: "Bolo", quantity: 4, price: 10 },
  ]);

  assert.equal(pedido.aguardando_estoque, 0);
  assert.equal(ledger.reservadoDe(pedido.id, PRODUTO), 4);
  assert.deepEqual(ledger.saldoDe(PRODUTO, ARMAZEM), {
    quantity: 10,
    reserved_quantity: 4,
  });
  const reservas = ledger.movements.filter((m) => m.tipo === "reserva");
  assert.equal(reservas.length, 1);
  assert.equal(reservas[0].quantidade, 4);
  assert.equal(reservas[0].origem_tipo, "pedido");
  assert.equal(reservas[0].origem_id, pedido.id);
  assert.ok(
    !pedidos.activities.some((a) => a.action_text.includes("aguardando estoque")),
  );
});

test("createOrder reserva parcial quando falta saldo e nasce aguardando estoque", async () => {
  ledger.setSaldo(PRODUTO, ARMAZEM, 3, 0);

  const pedido = await criarPedido([
    { product_id: PRODUTO, product_name: "Bolo", quantity: 5, price: 10 },
  ]);

  assert.ok(pedido.id);
  assert.equal(pedido.aguardando_estoque, 1);
  assert.equal(ledger.reservadoDe(pedido.id, PRODUTO), 3);
  assert.deepEqual(ledger.saldoDe(PRODUTO, ARMAZEM), {
    quantity: 3,
    reserved_quantity: 3,
  });
  assert.ok(
    pedidos.activities.some((a) =>
      a.action_text.includes("aguardando estoque"),
    ),
  );
});

test("createOrder sem saldo cria o pedido aguardando estoque (não recusa o pedido)", async () => {
  const pedido = await criarPedido([
    { product_id: PRODUTO, product_name: "Bolo", quantity: 2, price: 10 },
  ]);

  assert.ok(pedido.id);
  assert.equal(pedido.aguardando_estoque, 1);
  assert.equal(ledger.reservadoDe(pedido.id, PRODUTO), 0);
  assert.equal(ledger.movements.length, 0);
});

test("createOrder ignora itens sem produto no estoque", async () => {
  const pedido = await criarPedido([
    { product_id: null, product_name: "Item avulso", quantity: 2, price: 5 },
  ]);

  assert.equal(pedido.aguardando_estoque, 0);
  assert.equal(ledger.movements.length, 0);
});

test("createOrder com dois itens: um coberto e outro descoberto deixa o pedido aguardando", async () => {
  ledger.setSaldo(PRODUTO, ARMAZEM, 10, 0);
  ledger.setSaldo(12, ARMAZEM, 0, 0);

  const pedido = await criarPedido([
    { product_id: PRODUTO, product_name: "Bolo", quantity: 2, price: 10 },
    { product_id: 12, product_name: "Doce", quantity: 3, price: 5 },
  ]);

  assert.equal(pedido.aguardando_estoque, 1);
  assert.equal(ledger.reservadoDe(pedido.id, PRODUTO), 2);
  assert.equal(ledger.reservadoDe(pedido.id, 12), 0);
});

test("createOrder sobrevive a falha na reserva de um item e nasce aguardando estoque", async () => {
  ledger.setSaldo(PRODUTO, ARMAZEM, 10, 0);
  const registrarOriginal = EstoqueService.registrarMovimento;
  const restore = patchAll(EstoqueService, {
    registrarMovimento: async (u, payload) => {
      if (Number(payload.produto_id) === 99) {
        throw new Error("corrida com outro pedido (simulada)");
      }
      return registrarOriginal(u, payload);
    },
  });

  try {
    const pedido = await criarPedido([
      { product_id: PRODUTO, product_name: "Bolo", quantity: 2, price: 10 },
      { product_id: 99, product_name: "Trufa", quantity: 1, price: 5 },
    ]);

    assert.ok(pedido.id);
    assert.equal(pedido.aguardando_estoque, 1);
    assert.equal(ledger.reservadoDe(pedido.id, PRODUTO), 2);
    assert.equal(ledger.reservadoDe(pedido.id, 99), 0);
  } finally {
    restore();
  }
});

test("updateOrder com Cancelado reverte a reserva e limpa a flag, sem duplicar", async () => {
  ledger.setSaldo(PRODUTO, ARMAZEM, 10, 0);
  const pedido = await criarPedido([
    { product_id: PRODUTO, product_name: "Bolo", quantity: 4, price: 10 },
  ]);
  assert.equal(ledger.reservadoDe(pedido.id, PRODUTO), 4);

  const cancelado = await PedidosService.updateOrder(user, pedido.id, {
    status_pagamento: "Cancelado",
  });

  assert.equal(ledger.reservadoDe(pedido.id, PRODUTO), 0);
  assert.deepEqual(ledger.saldoDe(PRODUTO, ARMAZEM), {
    quantity: 10,
    reserved_quantity: 0,
  });
  const cancelamentos = ledger.movements.filter(
    (m) => m.tipo === "cancelamento",
  );
  assert.equal(cancelamentos.length, 1);
  assert.equal(cancelamentos[0].quantidade, 4);
  assert.equal(cancelamentos[0].origem_tipo, "pedido");
  assert.equal(cancelado.aguardando_estoque, 0);
  assert.ok(
    pedidos.activities.some((a) =>
      a.action_text.includes("reservas de estoque revertidas"),
    ),
  );

  // Cancelar de novo não reverte duas vezes.
  await PedidosService.updateOrder(user, pedido.id, {
    status_pagamento: "Cancelado",
  });
  assert.equal(
    ledger.movements.filter((m) => m.tipo === "cancelamento").length,
    1,
  );
});

test("moveOrder para coluna Cancelado reverte a reserva; para outra coluna não", async () => {
  ledger.setSaldo(PRODUTO, ARMAZEM, 10, 0);
  const pedido = await criarPedido([
    { product_id: PRODUTO, product_name: "Bolo", quantity: 3, price: 10 },
  ]);

  await PedidosService.moveOrder(user, pedido.id, 10);
  assert.equal(ledger.reservadoDe(pedido.id, PRODUTO), 3);

  await PedidosService.moveOrder(user, pedido.id, 99);
  assert.equal(ledger.reservadoDe(pedido.id, PRODUTO), 0);
  assert.equal(
    ledger.movements.filter((m) => m.tipo === "cancelamento").length,
    1,
  );
});

test("deleteOrder reverte a reserva e cancela o recebível do pedido", async () => {
  ledger.setSaldo(PRODUTO, ARMAZEM, 10, 0);
  const pedido = await criarPedido([
    { product_id: PRODUTO, product_name: "Bolo", quantity: 4, price: 10 },
  ]);

  const resultado = await PedidosService.deleteOrder(user, pedido.id);

  assert.equal(resultado.ok, true);
  assert.equal(ledger.reservadoDe(pedido.id, PRODUTO), 0);
  assert.equal(cancelReceivableCalls.length, 1);
  assert.equal(cancelReceivableCalls[0].task.id, pedido.id);
  assert.equal(cancelReceivableCalls[0].companyId, 1);
});

test("reavaliarPedidosAguardandoEstoque libera o pedido quando o estoque chega", async () => {
  ledger.setSaldo(PRODUTO, ARMAZEM, 3, 0);
  const pedido = await criarPedido([
    { product_id: PRODUTO, product_name: "Bolo", quantity: 5, price: 10 },
  ]);
  assert.equal(pedido.aguardando_estoque, 1);

  // Chegada de estoque: físico 3 → 8 (reserva de 3 preservada).
  ledger.setSaldo(PRODUTO, ARMAZEM, 8, 3);

  const resultado = await PedidosService.reavaliarPedidosAguardandoEstoque(1);

  assert.deepEqual(resultado, { avaliados: 1, liberados: 1 });
  assert.equal(ledger.reservadoDe(pedido.id, PRODUTO), 5);
  assert.deepEqual(ledger.saldoDe(PRODUTO, ARMAZEM), {
    quantity: 8,
    reserved_quantity: 5,
  });
  const atualizado = await PedidosService.getOrder(user, pedido.id);
  assert.equal(atualizado.aguardando_estoque, 0);
  assert.ok(
    pedidos.activities.some((a) => a.action_text.includes("pedido liberado")),
  );
});

test("reavaliar mantém aguardando quando a reposição cobre só parte do pedido", async () => {
  ledger.setSaldo(PRODUTO, ARMAZEM, 3, 0);
  const pedido = await criarPedido([
    { product_id: PRODUTO, product_name: "Bolo", quantity: 5, price: 10 },
  ]);

  // Chega só 1 unidade: reserva acumulada vai de 3 para 4 (falta 1).
  ledger.setSaldo(PRODUTO, ARMAZEM, 4, 3);

  const resultado = await PedidosService.reavaliarPedidosAguardandoEstoque(1);

  assert.deepEqual(resultado, { avaliados: 1, liberados: 0 });
  assert.equal(ledger.reservadoDe(pedido.id, PRODUTO), 4);
  const atualizado = await PedidosService.getOrder(user, pedido.id);
  assert.equal(atualizado.aguardando_estoque, 1);
});

test("reavaliar com filtro de produto só avalia pedidos daquele produto", async () => {
  ledger.setSaldo(PRODUTO, ARMAZEM, 1, 0);
  const comBolo = await criarPedido([
    { product_id: PRODUTO, product_name: "Bolo", quantity: 2, price: 10 },
  ]);
  const comDoce = await criarPedido([
    { product_id: 12, product_name: "Doce", quantity: 2, price: 5 },
  ]);

  // Só chega estoque de bolo.
  ledger.setSaldo(PRODUTO, ARMAZEM, 5, 1);

  const resultado = await PedidosService.reavaliarPedidosAguardandoEstoque(
    1,
    PRODUTO,
  );

  assert.equal(resultado.liberados, 1);
  assert.equal(
    (await PedidosService.getOrder(user, comBolo.id)).aguardando_estoque,
    0,
  );
  assert.equal(
    (await PedidosService.getOrder(user, comDoce.id)).aguardando_estoque,
    1,
  );
});
