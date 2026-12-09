/**
 * Testes de fluxo — Indústria (lote 2, passo 3).
 *
 * Cobre `server/modules/industria/service.js` (com o repositório da
 * Indústria em memória e o movimento de estoque no livro em memória de
 * `./fluxo-fakes.js`): a entrada do produto acabado é aplicada pelas
 * regras reais do domínio de estoque, sem banco.
 *
 * Regras cobertas:
 * - pedido de venda gera ordem de produção (uma por item com produto);
 *   venda de balcão (PDV) não gera ordem;
 * - ficha técnica: uma ativa por produto (a nova desativa a anterior e
 *   soma a versão);
 * - ao abrir a ordem, insumos necessários (quantidade × ficha técnica)
 *   com disponibilidade e o que falta;
 * - apontamento alimenta o estoque (entrada do produto acabado) e
 *   finaliza a ordem; bloqueia acima da quantidade e em ordem cancelada;
 * - planejamento: necessidade (ordens em aberto × ficha) − disponível −
 *   compras em andamento = lista de compra (compras sem tabela de itens:
 *   em_transito = 0, com o resumo das compras em andamento);
 * - cadeia completa: apontamento → entrada → reavaliação do pedido
 *   "aguardando estoque" → reserva → doc. saída liberado sem o flag
 *   `sem_ordem_producao`.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { beforeEach, afterEach } = require("node:test");
const db = require("../server/db");
const EventBus = require("../server/modules/_events");
const { registerEventListeners } = require("../server/modules/_eventListeners");
const IndustriaService = require("../server/modules/industria/service");
const IndustriaRepository = require("../server/modules/industria/repository");
const DocumentosSaidaService = require("../server/modules/documentos_saida/service");
const DocumentosSaidaRepository = require("../server/modules/documentos_saida/repository");
const PedidosService = require("../server/modules/pedidos/service");
const EstoqueService = require("../server/modules/estoque/service");
const EstoqueRepository = require("../server/modules/estoque/repository");
const ComprasRepository = require("../server/modules/compras/repository");
const FinanceiroService = require("../server/modules/financeiro/service");
const {
  createLedger,
  createPedidosFake,
  createIndustriaFake,
  patchAll,
  flush,
} = require("./fluxo-fakes");

registerEventListeners();

const user = { id: 7, company_id: 1 };
const ARMAZEM = 1;
const BOLO = 11;
const DOCE = 12;
const FARINHA = 21;
const ACUCAR = 22;

const PRODUTOS = [
  { id: BOLO, name: "Bolo", preco_custo: 8, unidade: "UN" },
  { id: DOCE, name: "Doce", preco_custo: 4, unidade: "UN" },
  { id: FARINHA, name: "Farinha", preco_custo: 2, unidade: "KG" },
  { id: ACUCAR, name: "Açúcar", preco_custo: 3, unidade: "KG" },
];

let ledger;
let pedidos;
let industria;
let restores;
let createdDocs;
let syncCalls;
let comprasAbertas;

function fichaBolo() {
  return IndustriaService.createFicha(user, {
    produto_id: BOLO,
    nome: "Bolo 1kg",
    insumos: [
      { insumo_produto_id: FARINHA, quantidade_por_unidade: 0.5 },
      { insumo_produto_id: ACUCAR, quantidade_por_unidade: 0.2 },
    ],
  });
}

beforeEach(() => {
  ledger = createLedger();
  pedidos = createPedidosFake(ledger);
  industria = createIndustriaFake();
  createdDocs = [];
  syncCalls = [];
  comprasAbertas = [];

  // registrarMovimento do ledger + evento, como o serviço real faz:
  // a entrada dispara o listener que reavalia os pedidos aguardando
  // estoque (ver _eventListeners.js).
  const registrarComEvento = async (u, payload) => {
    const resultado = await ledger.registrarMovimento(u, payload);
    EventBus.emit("estoque_movimento_registrado", {
      company_id: 1,
      movimento_id: resultado.movimento && resultado.movimento.id,
      produto_id: Number(payload.produto_id),
      armazem_id: Number(payload.armazem_id),
      tipo: String(payload.tipo || "").toLowerCase(),
      quantidade: Number(payload.quantidade),
      usuario_id: u && u.id,
      timestamp: new Date().toISOString(),
    });
    return resultado;
  };

  restores = [
    pedidos.install(),
    industria.install(),
    patchAll(EstoqueService, { registrarMovimento: registrarComEvento }),
    patchAll(EstoqueRepository, {
      listProdutos: async () => PRODUTOS.map((p) => ({ ...p })),
      listArmazens: async () => [{ id: ARMAZEM, nome: "Depósito 1" }],
    }),
    patchAll(ComprasRepository, {
      list: async () => comprasAbertas.map((c) => ({ ...c })),
    }),
    patchAll(db, {
      query: async (sql) => {
        const texto = String(sql || "");
        if (texto.includes("INFORMATION_SCHEMA")) {
          return { rows: [{ n: 1 }] };
        }
        if (texto.includes("apontamentos_producao")) {
          return { rows: [{ finalizado: industria.totalFinalizado(BOLO) }] };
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

test("createOrder gera uma ordem de produção por item com produto", async () => {
  const pedido = await PedidosService.createOrder(user, {
    title: "Pedido teste",
    cliente: "Maria",
    items: [
      { product_id: BOLO, product_name: "Bolo", quantity: 5, price: 20 },
      { product_id: DOCE, product_name: "Doce", quantity: 2, price: 10 },
    ],
  });

  const ordens = await IndustriaService.listOrdens(user, {
    pedido_id: pedido.id,
  });
  assert.equal(ordens.length, 2);
  assert.deepEqual(
    ordens.map((o) => [o.produto_id, Number(o.quantidade), o.status]),
    [
      [BOLO, 5, "ABERTA"],
      [DOCE, 2, "ABERTA"],
    ],
  );
  assert.ok(ordens.every((o) => Number(o.pedido_id) === Number(pedido.id)));
});

test("createOrder de balcão (PDV) não gera ordem de produção", async () => {
  const pedido = await PedidosService.createOrder(user, {
    title: "Venda PDV",
    cliente: "Cliente Balcão",
    source: "pdv",
    items: [{ product_id: BOLO, product_name: "Bolo", quantity: 3, price: 20 }],
  });

  const ordens = await IndustriaService.listOrdens(user, {
    pedido_id: pedido.id,
  });
  assert.equal(ordens.length, 0);
});

test("createFicha: segunda ficha desativa a anterior e soma a versão", async () => {
  const primeira = await fichaBolo();
  assert.equal(primeira.versao, 1);
  assert.equal(primeira.ativa, 1);
  assert.equal(primeira.insumos.length, 2);

  const segunda = await IndustriaService.createFicha(user, {
    produto_id: BOLO,
    insumos: [{ insumo_produto_id: FARINHA, quantidade_por_unidade: 0.6 }],
  });
  assert.equal(segunda.versao, 2);
  assert.equal(segunda.ativa, 1);

  const antiga = await IndustriaRepository.findFichaById(primeira.id, 1);
  assert.equal(antiga.ativa, 0);

  const atual = await IndustriaService.getFicha(user, segunda.id);
  assert.equal(atual.insumos.length, 1);
  assert.equal(Number(atual.insumos[0].quantidade_por_unidade), 0.6);
});

test("calcularInsumos: necessidade × ficha técnica, com o que falta", async () => {
  await fichaBolo();
  const ordem = await IndustriaService.createOrdem(user, {
    produto_id: BOLO,
    quantidade: 10,
  });
  ledger.setSaldo(FARINHA, ARMAZEM, 3, 0);
  ledger.setSaldo(ACUCAR, ARMAZEM, 5, 0);

  const calculo = await IndustriaService.calcularInsumos(user, ordem.id);

  assert.equal(calculo.sem_ficha_tecnica, false);
  assert.equal(calculo.quantidade_restante, 10);
  assert.equal(calculo.tem_falta, true);
  assert.deepEqual(
    calculo.insumos.map((i) => [
      i.insumo_produto_id,
      i.quantidade_necessaria,
      i.quantidade_disponivel,
      i.quantidade_falta,
    ]),
    [
      [FARINHA, 5, 3, 2],
      [ACUCAR, 2, 5, 0],
    ],
  );

  // A foto fica persistida na ordem.
  const snapshot = await IndustriaRepository.insumosForOrdem(ordem.id, 1);
  assert.equal(snapshot.length, 2);
  assert.equal(Number(snapshot[0].quantidade_falta), 2);
});

test("calcularInsumos sem ficha técnica sinaliza sem_ficha_tecnica", async () => {
  const ordem = await IndustriaService.createOrdem(user, {
    produto_id: DOCE,
    quantidade: 4,
  });

  const calculo = await IndustriaService.calcularInsumos(user, ordem.id);

  assert.equal(calculo.sem_ficha_tecnica, true);
  assert.deepEqual(calculo.insumos, []);
  assert.equal(calculo.tem_falta, false);
});

test("apontarProducao alimenta o estoque e finaliza a ordem", async () => {
  const ordem = await IndustriaService.createOrdem(user, {
    produto_id: BOLO,
    quantidade: 5,
  });

  const parcial = await IndustriaService.apontarProducao(user, ordem.id, {
    quantidade_finalizada: 3,
    armazem_id: ARMAZEM,
  });
  assert.equal(parcial.ordem.status, "EM_PRODUCAO");
  assert.equal(Number(parcial.ordem.quantidade_finalizada), 3);
  assert.deepEqual(ledger.saldoDe(BOLO, ARMAZEM), {
    quantity: 3,
    reserved_quantity: 0,
  });
  assert.deepEqual(
    ledger.movements.map((m) => [m.tipo, m.produto_id, m.quantidade, m.origem_tipo, m.origem_id]),
    [["entrada", BOLO, 3, "ordem_producao", ordem.id]],
  );

  const final = await IndustriaService.apontarProducao(user, ordem.id, {
    quantidade_finalizada: 2,
  });
  assert.equal(final.ordem.status, "FINALIZADA");
  assert.equal(Number(final.ordem.quantidade_finalizada), 5);
  assert.deepEqual(ledger.saldoDe(BOLO, ARMAZEM), {
    quantity: 5,
    reserved_quantity: 0,
  });
});

test("apontarProducao bloqueia acima da quantidade e em ordem cancelada", async () => {
  const ordem = await IndustriaService.createOrdem(user, {
    produto_id: BOLO,
    quantidade: 5,
  });

  await assert.rejects(
    () =>
      IndustriaService.apontarProducao(user, ordem.id, {
        quantidade_finalizada: 6,
        armazem_id: ARMAZEM,
      }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /passa a quantidade da ordem/);
      return true;
    },
  );
  assert.equal(ledger.movements.length, 0);

  await IndustriaService.cancelarOrdem(user, ordem.id);
  await assert.rejects(
    () =>
      IndustriaService.apontarProducao(user, ordem.id, {
        quantidade_finalizada: 1,
        armazem_id: ARMAZEM,
      }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /cancelada/);
      return true;
    },
  );
});

test("iniciar/cancelar respeitam as transições da ordem", async () => {
  const ordem = await IndustriaService.createOrdem(user, {
    produto_id: BOLO,
    quantidade: 2,
  });

  const iniciada = await IndustriaService.iniciarOrdem(user, ordem.id);
  assert.equal(iniciada.status, "EM_PRODUCAO");
  await assert.rejects(
    () => IndustriaService.iniciarOrdem(user, ordem.id),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /não pode iniciar/);
      return true;
    },
  );

  const cancelada = await IndustriaService.cancelarOrdem(user, ordem.id);
  assert.equal(cancelada.status, "CANCELADA");
  await assert.rejects(
    () => IndustriaService.cancelarOrdem(user, ordem.id),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /não pode ser cancelada/);
      return true;
    },
  );
});

test("planejamento lista o que falta: necessidade − disponível (compras sem itens não descontam)", async () => {
  await fichaBolo();
  comprasAbertas = [
    { id: 40, status: "APPROVED", valor_total: 100 },
    { id: 41, status: "RECEIVED", valor_total: 50 },
  ];
  await IndustriaService.createOrdem(user, {
    produto_id: BOLO,
    quantidade: 10,
  });
  await IndustriaService.createOrdem(user, {
    produto_id: DOCE,
    quantidade: 4,
  });
  ledger.setSaldo(FARINHA, ARMAZEM, 2, 0);
  ledger.setSaldo(ACUCAR, ARMAZEM, 1, 0);

  const plano = await IndustriaService.planejamento(user);

  assert.equal(plano.ordens_em_aberto, 2);
  assert.equal(plano.ordens_consideradas, 1);
  // Necessidade: farinha 10 × 0,5 = 5; açúcar 10 × 0,2 = 2.
  assert.deepEqual(
    plano.itens.map((i) => [
      i.insumo_produto_id,
      i.necessidade,
      i.disponivel,
      i.em_transito,
      i.quantidade_a_comprar,
    ]),
    [
      [FARINHA, 5, 2, 0, 3],
      [ACUCAR, 2, 1, 0, 1],
    ],
  );
  // A compra APPROVED existe, mas sem tabela de itens não dá para saber
  // quanto de cada insumo está a caminho: nada é descontado por insumo.
  assert.equal(plano.em_transito_descontado, false);
  assert.deepEqual(plano.compras_em_andamento, {
    total: 1,
    por_status: { APPROVED: 1, ORDERED: 0 },
    valor_total: 100,
  });
  assert.match(plano.limitacao, /não tem tabela de itens/);
  // A ordem do doce não tem ficha: aparece fora da necessidade.
  assert.equal(plano.sem_ficha_tecnica.length, 1);
  assert.equal(plano.sem_ficha_tecnica[0].produto_id, DOCE);
});

test("cadeia completa: apontamento libera o doc. saída sem o flag", async () => {
  await fichaBolo();

  // Pedido sem estoque: nasce aguardando estoque e com ordem de produção.
  const pedido = await PedidosService.createOrder(user, {
    title: "Pedido teste",
    cliente: "Maria",
    items: [{ product_id: BOLO, product_name: "Bolo", quantity: 5, price: 20 }],
  });
  assert.equal(pedido.aguardando_estoque, 1);
  const ordens = await IndustriaService.listOrdens(user, {
    pedido_id: pedido.id,
  });
  assert.equal(ordens.length, 1);
  const ordem = ordens[0];

  // Sem produção finalizada, a saída bloqueia mesmo com o pedido feito.
  await assert.rejects(
    () => DocumentosSaidaService.create(user, { pedido_id: pedido.id }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /ordem de produção/);
      return true;
    },
  );

  // Apontamento: entra o produto acabado e o pedido é reavaliado.
  await IndustriaService.apontarProducao(user, ordem.id, {
    quantidade_finalizada: 5,
    armazem_id: ARMAZEM,
  });
  await flush(50);

  const pedidoLiberado = await PedidosService.getOrder(user, pedido.id);
  assert.equal(pedidoLiberado.aguardando_estoque, 0);
  assert.equal(ledger.reservadoDe(pedido.id, BOLO), 5);

  // Agora a saída passa sem o flag: finalizado (5) e reserva (5) cobrem.
  const documento = await DocumentosSaidaService.create(user, {
    pedido_id: pedido.id,
  });
  assert.equal(documento.status, "EMITIDO");
  assert.equal(documento.sem_ordem_producao, false);
  assert.equal(documento.titulo.status, "PENDENTE");
  assert.equal(syncCalls.length, 1);

  // Entrada da produção, reserva na reavaliação e conversão reserva → saída.
  assert.deepEqual(
    ledger.movements.map((m) => [m.tipo, m.quantidade]),
    [
      ["entrada", 5],
      ["reserva", 5],
      ["cancelamento", 5],
      ["saida", 5],
    ],
  );
  assert.deepEqual(ledger.saldoDe(BOLO, ARMAZEM), {
    quantity: 0,
    reserved_quantity: 0,
  });
});
