/**
 * Testes de fluxo — PDV (lote 1).
 *
 * Cobre `server/modules/pdv/service.js` com o repositório de PDV e o
 * serviço de pedidos em memória: a venda de balcão não nasce paga e a
 * baixa só acontece por recebimento registrado.
 *
 * Regras cobertas:
 * - o checkout não herda "Pago" por padrão: a venda nasce PENDENTE;
 * - o checkout emite `pdv_venda_realizada` sem afirmar pagamento;
 * - o checkout rejeita produto fora do catálogo e venda sem itens;
 * - `payOrder` registra a baixa via `processaBaixaReceber` (origem pdv)
 *   e não desfaz o pagamento se a baixa falhar.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { beforeEach, afterEach } = require("node:test");
const EventBus = require("../server/modules/_events");
const PdvService = require("../server/modules/pdv/service");
const PdvRepository = require("../server/modules/pdv/repository");
const PedidosService = require("../server/modules/pedidos/service");
const FinanceiroService = require("../server/modules/financeiro/service");
const { patchAll } = require("./fluxo-fakes");

const user = { id: 7, company_id: 1 };

let restores;
let createOrderCalls;
let updateOrderCalls;
let baixaCalls;
let baixaDeveFalhar;

function capturarEvento(nome) {
  let resolver;
  const promessa = new Promise((resolve) => {
    resolver = resolve;
  });
  EventBus.once(nome, (payload) => resolver(payload));
  return promessa;
}

beforeEach(() => {
  createOrderCalls = [];
  updateOrderCalls = [];
  baixaCalls = [];
  baixaDeveFalhar = false;

  restores = [
    patchAll(PdvRepository, {
      products: async () => [
        { id: 11, name: "Bolo", price: 25 },
        { id: 12, name: "Doce", price: 5 },
      ],
    }),
    patchAll(PedidosService, {
      createOrder: async (u, payload) => {
        createOrderCalls.push({ user: u, payload });
        return { id: 77, ...payload, total_venda: 50 };
      },
      updateOrder: async (u, id, payload) => {
        updateOrderCalls.push({ user: u, id, payload });
        return { id, forma_pagamento: "PIX", ...payload };
      },
    }),
    patchAll(FinanceiroService, {
      processaBaixaReceber: async (payload) => {
        baixaCalls.push(payload);
        if (baixaDeveFalhar) throw new Error("financeiro indisponível (simulado)");
        return { recebimento: { id: 1 }, titulo: { id: 2, status: "PAGO" } };
      },
    }),
  ];
});

afterEach(() => {
  while (restores.length) restores.pop()();
});

test("checkout não nasce pago: status_pagamento padrão é Pendente", async () => {
  const pedido = await PdvService.checkout(user, {
    customer_name: "Ana",
    items: [{ product_id: 11, quantity: 2 }],
  });

  assert.equal(pedido.id, 77);
  assert.equal(createOrderCalls.length, 1);
  const payload = createOrderCalls[0].payload;
  assert.equal(payload.status_pagamento, "Pendente");
  assert.equal(payload.source, "pdv");
  assert.equal(payload.cliente, "Ana");
  assert.deepEqual(payload.items, [
    { product_id: 11, product_name: "Bolo", quantity: 2, price: 25 },
  ]);
  // O checkout não dá baixa nenhuma: não sabe se o pagamento aconteceu.
  assert.equal(baixaCalls.length, 0);
});

test("checkout emite pdv_venda_realizada sem afirmar pagamento", async () => {
  const evento = capturarEvento("pdv_venda_realizada");

  await PdvService.checkout(user, {
    customer_name: "Ana",
    items: [{ product_id: 12, quantity: 1 }],
  });

  const payload = await evento;
  assert.equal(payload.pedido_id, 77);
  assert.equal(payload.company_id, 1);
  assert.equal(payload.pedido_pago, undefined);
});

test("checkout rejeita produto fora do catálogo e venda sem itens", async () => {
  await assert.rejects(
    () =>
      PdvService.checkout(user, {
        items: [{ product_id: 999, quantity: 1 }],
      }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /não está disponível no catálogo/);
      return true;
    },
  );
  await assert.rejects(
    () => PdvService.checkout(user, { items: [] }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /ao menos um produto/);
      return true;
    },
  );
  assert.equal(createOrderCalls.length, 0);
});

test("payOrder marca o pedido como pago e registra a baixa com origem pdv", async () => {
  const evento = capturarEvento("pdv_pedido_pago");

  const pedido = await PdvService.payOrder(user, 77);

  assert.equal(pedido.id, 77);
  assert.equal(updateOrderCalls.length, 1);
  assert.equal(updateOrderCalls[0].id, 77);
  assert.equal(updateOrderCalls[0].payload.status_pagamento, "Pago");
  assert.equal(baixaCalls.length, 1);
  assert.deepEqual(baixaCalls[0], {
    companyId: 1,
    pedidoId: 77,
    origem: "pdv",
    forma_pagamento: "PIX",
  });
  const payload = await evento;
  assert.equal(payload.pedido_id, 77);
});

test("payOrder não desfaz o pagamento se a baixa no financeiro falhar", async () => {
  baixaDeveFalhar = true;

  const pedido = await PdvService.payOrder(user, 77);

  assert.equal(pedido.id, 77);
  assert.equal(baixaCalls.length, 1);
});
