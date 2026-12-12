/**
 * Testes de fluxo — recebimento de compra e Event Bus (lote 1).
 *
 * Cobre `server/modules/compras/service.js` (`receive`), a state machine
 * (`server/modules/compras/stateMachine.js`) e os listeners de
 * `server/modules/_eventListeners.js`, com repositórios e estoque em
 * memória (`./fluxo-fakes.js`).
 *
 * Regras cobertas:
 * - receber a compra (ORDERED → RECEIVED) emite `compra_recebida`;
 * - o listener dá entrada no estoque por item e cria a conta a pagar
 *   (DESPESA) com o valor total da compra — incluindo o caso sem itens;
 * - dedup da entrada por origem (compra, produto) e da conta a pagar;
 * - `pedido_pago` dá baixa via `processaBaixaReceber`;
 * - entrada de estoque reavalia os pedidos aguardando estoque.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { beforeEach, afterEach } = require("node:test");
const db = require("../server/db");
const EventBus = require("../server/modules/_events");
const { registerEventListeners } = require("../server/modules/_eventListeners");
const ComprasService = require("../server/modules/compras/service");
const CompraStateMachine = require("../server/modules/compras/stateMachine");
const ComprasRepository = require("../server/modules/compras/repository");
const EstoqueService = require("../server/modules/estoque/service");
const EstoqueRepository = require("../server/modules/estoque/repository");
const FinanceiroService = require("../server/modules/financeiro/service");
const FinanceiroRepository = require("../server/modules/financeiro/repository");
const PedidosService = require("../server/modules/pedidos/service");
const {
  createLedger,
  patchAll,
  flush,
} = require("./fluxo-fakes");

const user = { id: 7, company_id: 1 };

registerEventListeners();

let ledger;
let restores;
let compraAtual;
let contaExistente;
let entradasRegistradas;
let createFinanceiroCalls;
let baixaCalls;
let reavaliarCalls;
let sqlExecutado;
let findByIdCalls;

beforeEach(() => {
  ledger = createLedger();
  compraAtual = null;
  contaExistente = null;
  entradasRegistradas = new Set();
  createFinanceiroCalls = [];
  baixaCalls = [];
  reavaliarCalls = [];
  sqlExecutado = [];
  findByIdCalls = 0;

  restores = [
    patchAll(db, {
      query: async (sql) => {
        sqlExecutado.push(String(sql || ""));
        return { rows: [], rowCount: 1 };
      },
    }),
    patchAll(ComprasRepository, {
      findById: async (id) => {
        findByIdCalls += 1;
        if (!compraAtual) return null;
        // receive() lê a compra antes e depois da transição.
        return findByIdCalls > 1
          ? { ...compraAtual, status: "RECEIVED" }
          : { ...compraAtual };
      },
    }),
    patchAll(EstoqueRepository, {
      existeMovimentoOrigem: async (companyId, origemTipo, origemId, tipo, produtoId) =>
        entradasRegistradas.has(`${origemId}:${produtoId}`),
      listArmazens: async () => [{ id: 1, nome: "Depósito 1" }],
    }),
    patchAll(EstoqueService, {
      registrarMovimento: async (u, payload) => {
        const resultado = await ledger.registrarMovimento(u, payload);
        if (payload.origem_tipo === "compra") {
          entradasRegistradas.add(`${payload.origem_id}:${payload.produto_id}`);
        }
        return resultado;
      },
    }),
    patchAll(FinanceiroService, {
      create: async (u, data) => {
        createFinanceiroCalls.push({ user: u, data });
        return { id: 800, ...data };
      },
      processaBaixaReceber: async (payload) => {
        baixaCalls.push(payload);
        return {
          recebimento: { id: 1 },
          titulo: { id: 2, status: "PAGO" },
        };
      },
    }),
    patchAll(FinanceiroRepository, {
      findByReference: async () => contaExistente,
    }),
    patchAll(PedidosService, {
      reavaliarPedidosAguardandoEstoque: async (companyId, produtoId) => {
        reavaliarCalls.push({ companyId, produtoId });
        return { avaliados: 0, liberados: 0 };
      },
    }),
  ];
});

afterEach(() => {
  while (restores.length) restores.pop()();
});

test("receive emite compra_recebida e o listener dá entrada e cria a conta a pagar", async () => {
  compraAtual = { id: 30, numero: "CP-30", valor_total: 860.4, status: "ORDERED" };

  const resultado = await ComprasService.receive(user, 30, [
    { produto_id: 11, quantidade: 2, custo_unitario: 10 },
    { produto_id: 12, quantidade: 3, custo_unitario: 5 },
  ]);
  await flush();

  assert.equal(resultado.status, "RECEIVED");

  // A transição usou UPDATE sem updated_by (a coluna não existe).
  assert.ok(sqlExecutado.some((sql) => sql.includes("UPDATE compras")));
  assert.ok(!sqlExecutado.some((sql) => sql.includes("updated_by")));

  // Entrada no estoque, um movimento por item recebido.
  const entradas = ledger.movements.filter((m) => m.tipo === "entrada");
  assert.deepEqual(
    entradas.map((m) => [m.produto_id, m.quantidade, m.origem_tipo, m.origem_id]),
    [
      [11, 2, "compra", 30],
      [12, 3, "compra", 30],
    ],
  );
  assert.deepEqual(ledger.saldoDe(11, 1), { quantity: 2, reserved_quantity: 0 });
  assert.deepEqual(ledger.saldoDe(12, 1), { quantity: 3, reserved_quantity: 0 });

  // Conta a pagar com o valor total da compra.
  assert.equal(createFinanceiroCalls.length, 1);
  const conta = createFinanceiroCalls[0].data;
  assert.equal(conta.type, "DESPESA");
  assert.equal(conta.amount, 860.4);
  assert.equal(conta.status, "PENDENTE");
  assert.equal(conta.reference_type, "compra");
  assert.equal(conta.reference_id, 30);
  assert.match(conta.description, /CP-30/);
});

test("receive rejeita compra fora de ORDERED e não emite o evento", async () => {
  compraAtual = { id: 31, numero: "CP-31", valor_total: 100, status: "DRAFT" };

  await assert.rejects(
    () => ComprasService.receive(user, 31, [{ produto_id: 11, quantidade: 1 }]),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /não está aprovada\/ordenada/);
      return true;
    },
  );
  await flush();

  assert.equal(ledger.movements.length, 0);
  assert.equal(createFinanceiroCalls.length, 0);
});

test("listener compra_recebida sem itens não movimenta estoque, mas cria a conta a pagar", async () => {
  compraAtual = { id: 32, numero: "CP-32", valor_total: 100, status: "RECEIVED" };

  EventBus.emit("compra_recebida", {
    compra_id: 32,
    company_id: 1,
    recebido_por: 7,
    itens: [],
  });
  await flush();

  assert.equal(ledger.movements.length, 0);
  assert.equal(createFinanceiroCalls.length, 1);
  assert.equal(createFinanceiroCalls[0].data.amount, 100);
});

test("listener compra_recebida sem valor total não cria conta a pagar", async () => {
  compraAtual = { id: 33, numero: "CP-33", valor_total: 0, status: "RECEIVED" };

  EventBus.emit("compra_recebida", {
    compra_id: 33,
    company_id: 1,
    recebido_por: 7,
    itens: [{ produto_id: 11, quantidade: 2 }],
  });
  await flush();

  assert.equal(ledger.movements.length, 1);
  assert.equal(createFinanceiroCalls.length, 0);
});

test("listener compra_recebida ignora item cuja entrada já foi registrada", async () => {
  compraAtual = { id: 34, numero: "CP-34", valor_total: 50, status: "RECEIVED" };
  entradasRegistradas.add("34:11");

  EventBus.emit("compra_recebida", {
    compra_id: 34,
    company_id: 1,
    recebido_por: 7,
    itens: [
      { produto_id: 11, quantidade: 2 },
      { produto_id: 12, quantidade: 1 },
    ],
  });
  await flush();

  assert.deepEqual(
    ledger.movements.map((m) => [m.produto_id, m.quantidade]),
    [[12, 1]],
  );
});

test("listener compra_recebida não duplica conta a pagar existente", async () => {
  compraAtual = { id: 35, numero: "CP-35", valor_total: 200, status: "RECEIVED" };
  contaExistente = { id: 5, reference_type: "compra", reference_id: 35 };

  EventBus.emit("compra_recebida", {
    compra_id: 35,
    company_id: 1,
    recebido_por: 7,
    itens: [{ produto_id: 11, quantidade: 1 }],
  });
  await flush();

  assert.equal(ledger.movements.length, 1);
  assert.equal(createFinanceiroCalls.length, 0);
});

test("listener compra_recebida sem company_id/compra_id ignora o evento", async () => {
  EventBus.emit("compra_recebida", { itens: [{ produto_id: 11, quantidade: 1 }] });
  await flush();

  assert.equal(ledger.movements.length, 0);
  assert.equal(createFinanceiroCalls.length, 0);
});

test("listener pedido_pago dá baixa via processaBaixaReceber", async () => {
  EventBus.emit("pedido_pago", { company_id: 1, pedido_id: 77 });
  await flush();

  assert.equal(baixaCalls.length, 1);
  assert.deepEqual(baixaCalls[0], { companyId: 1, pedidoId: 77 });
});

test("listener estoque_movimento_registrado reavalia pedidos só na entrada", async () => {
  EventBus.emit("estoque_movimento_registrado", {
    company_id: 1,
    produto_id: 11,
    tipo: "entrada",
  });
  await flush();
  assert.deepEqual(reavaliarCalls, [{ companyId: 1, produtoId: 11 }]);

  EventBus.emit("estoque_movimento_registrado", {
    company_id: 1,
    produto_id: 11,
    tipo: "saida",
  });
  EventBus.emit("estoque_movimento_registrado", {
    company_id: 1,
    tipo: "entrada",
  });
  await flush();
  assert.equal(reavaliarCalls.length, 1);
});

test("state machine: ORDERED → RECEIVED é válida; DRAFT → RECEIVED não é", () => {
  assert.equal(CompraStateMachine.podeTransicionar("ORDERED", "RECEIVED"), true);
  assert.equal(CompraStateMachine.podeTransicionar("DRAFT", "RECEIVED"), false);
  assert.equal(CompraStateMachine.podeTransicionar("RECEIVED", "ORDERED"), false);
  assert.deepEqual(CompraStateMachine.transicoesPermitidas("ORDERED"), [
    "RECEIVED",
    "CANCELLED",
  ]);
  assert.deepEqual(CompraStateMachine.transicoesPermitidas("RECEIVED"), [
    "INVOICED",
    "CLOSED",
  ]);
});
