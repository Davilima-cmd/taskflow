/**
 * Testes de fluxo — documento de saída (lote 1, passo 2).
 *
 * Cobre `server/modules/documentos_saida/service.js` com repositórios e
 * movimento de estoque em memória (`./fluxo-fakes.js`): a baixa é
 * aplicada pelas regras reais do domínio de estoque, sem banco.
 *
 * Regras cobertas:
 * - conversão reserva → saída na ordem obrigatória (cancelamento da
 *   reserva e depois baixa do físico);
 * - bloqueio da saída sem reserva suficiente;
 * - bloqueio padrão da checagem de ordem de produção e liberação com o
 *   flag explícito `sem_ordem_producao` (ou o alias
 *   `ignorar_checa_producao`);
 * - saída não passa a quantidade pedida (considerando o já saído);
 * - criação do título a receber a partir da saída (não do pedido).
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { beforeEach, afterEach } = require("node:test");
const db = require("../server/db");
const DocumentosSaidaService = require("../server/modules/documentos_saida/service");
const DocumentosSaidaRepository = require("../server/modules/documentos_saida/repository");
const FinanceiroService = require("../server/modules/financeiro/service");
const {
  createLedger,
  createPedidosFake,
  patchAll,
} = require("./fluxo-fakes");

const user = { id: 7, company_id: 1 };
const ARMAZEM = 1;
const PRODUTO = 11;
const PEDIDO_ID = 50;

let ledger;
let pedidos;
let restores;
let createdDocs;
let syncCalls;
let dbState;

function seedPedidoComReserva(quantidadePedido, quantidadeReservada) {
  const pedido = pedidos.seed(
    {
      id: PEDIDO_ID,
      cliente: "Maria",
      vendedor: "João",
      valor_total: 100,
      status_pagamento: "Pendente",
    },
    [
      {
        product_id: PRODUTO,
        product_name: "Bolo",
        quantity: quantidadePedido,
        price: 20,
      },
    ],
  );
  ledger.setSaldo(PRODUTO, ARMAZEM, quantidadeReservada, 0);
  return { pedido, seedReserva: ledger.registrarMovimento(user, {
    tipo: "reserva",
    produto_id: PRODUTO,
    armazem_id: ARMAZEM,
    quantidade: quantidadeReservada,
    origem_tipo: "pedido",
    origem_id: PEDIDO_ID,
  }) };
}

beforeEach(() => {
  ledger = createLedger();
  pedidos = createPedidosFake(ledger);
  createdDocs = [];
  syncCalls = [];
  // Estado da checagem de ordem de produção: por padrão o módulo
  // Indústria não existe (sem tabela ordens_producao).
  dbState = { ordensExistem: false, finalizado: 0, falharApontamentos: false };

  restores = [
    pedidos.install(),
    patchAll(db, {
      query: async (sql) => {
        const texto = String(sql || "");
        if (texto.includes("INFORMATION_SCHEMA")) {
          return { rows: [{ n: dbState.ordensExistem ? 1 : 0 }] };
        }
        if (texto.includes("apontamentos_producao")) {
          if (dbState.falharApontamentos) {
            throw new Error("tabela de apontamentos divergente (simulado)");
          }
          return { rows: [{ finalizado: dbState.finalizado }] };
        }
        throw new Error(`query inesperada no teste: ${texto.slice(0, 80)}`);
      },
    }),
    patchAll(DocumentosSaidaRepository, {
      quantidadeJaSaiuPorProduto: async () => [],
      create: async (data) => {
        const doc = { id: 500 + createdDocs.length, ...data };
        createdDocs.push(doc);
        return doc;
      },
      insertItens: async (documentoId, itens) =>
        itens.map((item, i) => ({
          id: i + 1,
          documento_saida_id: documentoId,
          ...item,
        })),
    }),
    patchAll(FinanceiroService, {
      syncReceivableFromOrder: async (pedido, companyId) => {
        syncCalls.push({ pedido, companyId });
        return { id: 900, status: "PENDENTE", amount: pedido.valor_total };
      },
    }),
  ];
});

afterEach(() => {
  while (restores.length) restores.pop()();
});

test("create emite a saída: converte reserva em saída e cria o título a receber", async () => {
  const { seedReserva } = seedPedidoComReserva(5, 5);
  await seedReserva;

  const resultado = await DocumentosSaidaService.create(user, {
    pedido_id: PEDIDO_ID,
    sem_ordem_producao: true,
  });

  assert.equal(resultado.status, "EMITIDO");
  assert.equal(resultado.sem_ordem_producao, true);
  assert.equal(resultado.valor_total, 100);
  assert.equal(createdDocs.length, 1);
  assert.equal(resultado.titulo.status, "PENDENTE");

  // O financeiro nasce do doc. saída: sync chamado com o pedido, uma vez.
  assert.equal(syncCalls.length, 1);
  assert.equal(syncCalls[0].pedido.id, PEDIDO_ID);
  assert.equal(syncCalls[0].companyId, 1);

  // Conversão na ordem obrigatória: cancelamento da reserva e depois saída.
  const conversao = ledger.movements.slice(1);
  assert.deepEqual(
    conversao.map((m) => [m.tipo, m.quantidade]),
    [
      ["cancelamento", 5],
      ["saida", 5],
    ],
  );
  assert.equal(conversao[0].origem_tipo, "pedido");
  assert.equal(conversao[0].origem_id, PEDIDO_ID);
  assert.equal(conversao[1].origem_tipo, "documento_saida");
  assert.equal(conversao[1].origem_id, resultado.id);

  // Saldo final: físico baixado e reserva zerada.
  assert.deepEqual(ledger.saldoDe(PRODUTO, ARMAZEM), {
    quantity: 0,
    reserved_quantity: 0,
  });
  assert.ok(
    pedidos.activities.some((a) =>
      a.action_text.includes(`Documento de saída #${resultado.id} emitido`),
    ),
  );
});

test("create sem o flag bloqueia quando não há produção finalizada", async () => {
  const { seedReserva } = seedPedidoComReserva(5, 5);
  await seedReserva;

  await assert.rejects(
    () => DocumentosSaidaService.create(user, { pedido_id: PEDIDO_ID }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /ordem de produção/);
      assert.match(err.message, /sem_ordem_producao=true/);
      return true;
    },
  );

  // Nada foi gravado nem movimentado além da reserva inicial.
  assert.equal(createdDocs.length, 0);
  assert.equal(syncCalls.length, 0);
  assert.equal(ledger.movements.length, 1);
});

test("create com o alias ignorar_checa_producao também libera a saída", async () => {
  const { seedReserva } = seedPedidoComReserva(5, 5);
  await seedReserva;

  const resultado = await DocumentosSaidaService.create(user, {
    pedido_id: PEDIDO_ID,
    ignorar_checa_producao: true,
  });

  assert.equal(resultado.status, "EMITIDO");
  assert.equal(resultado.sem_ordem_producao, true);
  assert.equal(ledger.movements.length, 3);
});

test("create bloqueia saída sem reserva suficiente (pedido aguardando estoque)", async () => {
  const { seedReserva } = seedPedidoComReserva(5, 2);
  await seedReserva;

  await assert.rejects(
    () =>
      DocumentosSaidaService.create(user, {
        pedido_id: PEDIDO_ID,
        sem_ordem_producao: true,
      }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /sem reserva suficiente/);
      assert.match(err.message, /reservado: 2/);
      return true;
    },
  );

  assert.equal(createdDocs.length, 0);
  assert.equal(syncCalls.length, 0);
});

test("create bloqueia saída acima da quantidade pedida", async () => {
  const { seedReserva } = seedPedidoComReserva(5, 5);
  await seedReserva;

  await assert.rejects(
    () =>
      DocumentosSaidaService.create(user, {
        pedido_id: PEDIDO_ID,
        sem_ordem_producao: true,
        itens: [{ product_id: PRODUTO, quantidade: 6 }],
      }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /passa a quantidade pedida/);
      return true;
    },
  );

  assert.equal(createdDocs.length, 0);
});

test("create aceita saída parcial e respeita o que já saiu do pedido", async () => {
  const { seedReserva } = seedPedidoComReserva(5, 5);
  await seedReserva;
  restores.push(
    patchAll(DocumentosSaidaRepository, {
      quantidadeJaSaiuPorProduto: async () => [
        { product_id: PRODUTO, quantidade: 3 },
      ],
    }),
  );

  const parcial = await DocumentosSaidaService.create(user, {
    pedido_id: PEDIDO_ID,
    sem_ordem_producao: true,
    itens: [{ product_id: PRODUTO, quantidade: 2 }],
  });

  assert.equal(parcial.status, "EMITIDO");
  assert.deepEqual(
    ledger.movements.slice(1).map((m) => [m.tipo, m.quantidade]),
    [
      ["cancelamento", 2],
      ["saida", 2],
    ],
  );
  assert.deepEqual(ledger.saldoDe(PRODUTO, ARMAZEM), {
    quantity: 3,
    reserved_quantity: 3,
  });

  // O restante (3) já saiu: pedir 3 agora passa do pedido (3 + 3 > 5).
  await assert.rejects(
    () =>
      DocumentosSaidaService.create(user, {
        pedido_id: PEDIDO_ID,
        sem_ordem_producao: true,
        itens: [{ product_id: PRODUTO, quantidade: 3 }],
      }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /passa a quantidade pedida/);
      return true;
    },
  );
});

test("create rejeita item que não pertence ao pedido", async () => {
  const { seedReserva } = seedPedidoComReserva(5, 5);
  await seedReserva;

  await assert.rejects(
    () =>
      DocumentosSaidaService.create(user, {
        pedido_id: PEDIDO_ID,
        sem_ordem_producao: true,
        itens: [{ product_id: 999, quantidade: 1 }],
      }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /não pertence ao pedido/);
      return true;
    },
  );
  assert.equal(createdDocs.length, 0);
});

test("create exige pedido existente com itens", async () => {
  await assert.rejects(
    () =>
      DocumentosSaidaService.create(user, {
        pedido_id: 999,
        sem_ordem_producao: true,
      }),
    (err) => {
      assert.equal(err.statusCode, 404);
      assert.match(err.message, /Pedido não encontrado/);
      return true;
    },
  );

  pedidos.seed(
    { id: 51, cliente: "Ana", valor_total: 0, status_pagamento: "Pendente" },
    [],
  );
  await assert.rejects(
    () =>
      DocumentosSaidaService.create(user, {
        pedido_id: 51,
        sem_ordem_producao: true,
      }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /não tem itens/);
      return true;
    },
  );
});

test("verificarOrdemProducao retorna 0 sem a tabela e fail-closed em erro", async () => {
  assert.equal(
    await DocumentosSaidaService.verificarOrdemProducao(1, PRODUTO),
    0,
  );

  // Com a Indústria existindo, devolve a quantidade finalizada.
  dbState.ordensExistem = true;
  dbState.finalizado = 7;
  assert.equal(
    await DocumentosSaidaService.verificarOrdemProducao(1, PRODUTO),
    7,
  );

  // Erro na consulta de apontamentos: 0 finalizado (saída bloqueada sem o flag).
  dbState.falharApontamentos = true;
  assert.equal(
    await DocumentosSaidaService.verificarOrdemProducao(1, PRODUTO),
    0,
  );
});
