/**
 * Testes de fluxo — orçamento → pedido (lote 1).
 *
 * Cobre `server/modules/orcamentos/service.js` com o repositório de
 * orçamentos e o serviço de pedidos em memória.
 *
 * Regras cobertas:
 * - a conversão cria o pedido via `PedidosService.createOrder` (que já
 *   reserva o estoque e pode nascer "aguardando estoque") e marca o
 *   orçamento como CONVERTIDO com o pedido vinculado;
 * - só orçamento ABERTO ou APROVADO vira pedido;
 * - o financeiro do pedido não nasce na conversão (nasce do doc. saída);
 * - validações de criação/alteração do orçamento.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { beforeEach, afterEach } = require("node:test");
const OrcamentosService = require("../server/modules/orcamentos/service");
const OrcamentosRepository = require("../server/modules/orcamentos/repository");
const PedidosService = require("../server/modules/pedidos/service");
const FinanceiroService = require("../server/modules/financeiro/service");
const { patchAll } = require("./fluxo-fakes");

const user = { id: 7, company_id: 1 };

let restores;
let orcamentos;
let createOrderCalls;
let updateCalls;
let createCalls;
let syncCalls;

function orcamentoFake(overrides = {}) {
  return {
    id: 5,
    vendedor: "João",
    cliente: "Maria",
    customer_id: null,
    seller_id: null,
    valor_total: 120,
    status: "ABERTO",
    validade: null,
    observacoes: "Entregar sexta",
    ...overrides,
  };
}

beforeEach(() => {
  orcamentos = new Map();
  createOrderCalls = [];
  updateCalls = [];
  createCalls = [];
  syncCalls = [];

  restores = [
    patchAll(OrcamentosRepository, {
      findById: async (id) => {
        const orcamento = orcamentos.get(Number(id));
        return orcamento ? { ...orcamento } : null;
      },
      itensForOrcamento: async (id) => orcamentos.get(Number(id))?.itens || [],
      create: async (data) => {
        const criado = { id: 5, ...data };
        orcamentos.set(criado.id, { ...criado, itens: [] });
        createCalls.push(criado);
        return { ...criado };
      },
      insertItens: async (orcamentoId, itens) => {
        const orcamento = orcamentos.get(Number(orcamentoId));
        if (orcamento) orcamento.itens = itens;
        return itens.map((item, i) => ({ id: i + 1, ...item }));
      },
      replaceItens: async (orcamentoId, itens) => {
        const orcamento = orcamentos.get(Number(orcamentoId));
        if (orcamento) orcamento.itens = itens;
        return itens;
      },
      update: async (id, companyId, data) => {
        const orcamento = orcamentos.get(Number(id));
        if (!orcamento) return null;
        updateCalls.push({ id: Number(id), data });
        Object.assign(orcamento, data);
        return { ...orcamento };
      },
      softDelete: async (id) => orcamentos.delete(Number(id)),
    }),
    patchAll(PedidosService, {
      createOrder: async (u, payload) => {
        createOrderCalls.push({ user: u, payload });
        return { id: 200, ...payload };
      },
    }),
    patchAll(FinanceiroService, {
      syncReceivableFromOrder: async (pedido, companyId) => {
        syncCalls.push({ pedido, companyId });
        return { id: 900, status: "PENDENTE" };
      },
    }),
  ];
});

afterEach(() => {
  while (restores.length) restores.pop()();
});

test("converter cria o pedido e marca o orçamento como CONVERTIDO", async () => {
  orcamentos.set(5, {
    ...orcamentoFake(),
    itens: [
      { product_id: 11, product_name: "Bolo", quantidade: 2, preco_unitario: 60 },
    ],
  });

  const resultado = await OrcamentosService.converter(user, 5);

  assert.equal(createOrderCalls.length, 1);
  const payload = createOrderCalls[0].payload;
  assert.equal(payload.title, "Orçamento #5 - Maria");
  assert.equal(payload.cliente, "Maria");
  assert.equal(payload.vendedor, "João");
  assert.equal(payload.valor_total, 120);
  assert.equal(payload.source, "orcamento");
  assert.deepEqual(payload.items, [
    { product_id: 11, product_name: "Bolo", quantity: 2, price: 60 },
  ]);
  // A conversão não cria financeiro: o título nasce do doc. saída.
  assert.equal(syncCalls.length, 0);

  assert.equal(updateCalls.length, 1);
  assert.deepEqual(updateCalls[0].data, {
    status: "CONVERTIDO",
    pedido_id: 200,
  });
  assert.equal(resultado.status, "CONVERTIDO");
  assert.equal(resultado.pedido.id, 200);
  assert.equal(resultado.itens.length, 1);
});

test("converter só aceita orçamento ABERTO ou APROVADO", async () => {
  for (const status of ["RECUSADO", "CONVERTIDO"]) {
    orcamentos.set(5, {
      ...orcamentoFake({ status }),
      itens: [
        { product_id: 11, product_name: "Bolo", quantidade: 1, preco_unitario: 10 },
      ],
    });
    await assert.rejects(
      () => OrcamentosService.converter(user, 5),
      (err) => {
        assert.equal(err.statusCode, 400);
        assert.match(err.message, /Só orçamento ABERTO ou APROVADO/);
        return true;
      },
    );
  }
  assert.equal(createOrderCalls.length, 0);

  orcamentos.set(5, {
    ...orcamentoFake({ status: "APROVADO" }),
    itens: [
      { product_id: 11, product_name: "Bolo", quantidade: 1, preco_unitario: 10 },
    ],
  });
  const resultado = await OrcamentosService.converter(user, 5);
  assert.equal(resultado.status, "CONVERTIDO");
});

test("converter exige orçamento existente com itens", async () => {
  await assert.rejects(
    () => OrcamentosService.converter(user, 999),
    (err) => {
      assert.equal(err.statusCode, 404);
      assert.match(err.message, /Orçamento não encontrado/);
      return true;
    },
  );

  orcamentos.set(5, { ...orcamentoFake(), itens: [] });
  await assert.rejects(
    () => OrcamentosService.converter(user, 5),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /não tem itens/);
      return true;
    },
  );
  assert.equal(createOrderCalls.length, 0);
});

test("create valida cliente, itens e status; calcula o total dos itens", async () => {
  const criado = await OrcamentosService.create(user, {
    cliente: "Ana",
    itens: [
      { product_id: 11, product_name: "Bolo", quantidade: 2, preco_unitario: 30 },
      { product_id: 12, product_name: "Doce", quantidade: 1, preco_unitario: 5 },
    ],
  });

  assert.equal(criado.status, "ABERTO");
  assert.equal(criado.valor_total, 65);
  assert.equal(createCalls.length, 1);
  assert.equal(orcamentos.get(5).itens.length, 2);

  await assert.rejects(
    () =>
      OrcamentosService.create(user, {
        itens: [{ product_id: 11, quantidade: 1 }],
      }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /Cliente é obrigatório/);
      return true;
    },
  );
  await assert.rejects(
    () => OrcamentosService.create(user, { cliente: "Ana", itens: [] }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /ao menos um item/);
      return true;
    },
  );
  await assert.rejects(
    () =>
      OrcamentosService.create(user, {
        cliente: "Ana",
        status: "INVALIDO",
        itens: [{ product_id: 11, quantidade: 1 }],
      }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /Status inválido/);
      return true;
    },
  );
});

test("update bloqueia orçamento CONVERTIDO ou RECUSADO", async () => {
  for (const status of ["CONVERTIDO", "RECUSADO"]) {
    orcamentos.set(5, { ...orcamentoFake({ status }), itens: [] });
    await assert.rejects(
      () => OrcamentosService.update(user, 5, { cliente: "Outro" }),
      (err) => {
        assert.equal(err.statusCode, 400);
        assert.match(err.message, /não pode ser alterado/);
        return true;
      },
    );
  }
  assert.equal(updateCalls.length, 0);
});
