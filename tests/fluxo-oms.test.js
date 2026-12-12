/**
 * Testes de fluxo — OMS (lote 2, passo 7).
 *
 * Cobre `server/modules/oms/domain.js` (puro) e
 * `server/modules/oms/service.js` (com o repositório do OMS em memória e
 * os pedidos no fake de `./fluxo-fakes.js`): sem banco.
 *
 * Regras cobertas:
 * - pedido pronto (doc. saída EMITIDO) entra na agenda; sem parada ativa
 *   está AGENDADO; com parada, a agenda mostra o status da entrega;
 * - montagem da rota por pedido pronto: ordem por prazo/prioridade e
 *   posição sequencial; pedido sem doc. saída não entra; pedido já em
 *   rota ativa não entra duas vezes; montar_da_agenda inclui os prontos
 *   aguardando rota;
 * - separação/expedição com state machine: ordem ABERTA → EM_SEPARACAO
 *   → SEPARADA move as paradas AGENDADO → SEPARADO; entrega
 *   SEPARADO → CARREGADO → EM_ROTA → ENTREGUE; transição inválida
 *   bloqueia; cancelar em rota exige motivo; última entrega conclui a
 *   rota (CONCLUIDA) e a primeira saída do planejamento a põe EM_ANDAMENTO;
 * - monitor: resumo por status de entrega e prontos aguardando rota;
 * - rota do motorista: sem vínculo usuário→motorista dá 404; com vínculo,
 *   devolve a rota ativa com mapa (embed OSM + links Google Maps);
 * - mapa: URLs do OpenStreetMap e do Google Maps sem chave de API.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { beforeEach, afterEach } = require("node:test");
const {
  STATUS_ENTREGA,
  podeTransicionarEntrega,
  transicoesPermitidasEntrega,
  montarRota,
  anexarParadasAosProntos,
  buildOsmEmbedUrl,
  buildGoogleMapsRouteUrl,
  buildGoogleMapsNavegacaoUrl,
} = require("../server/modules/oms/domain");
const OmsService = require("../server/modules/oms/service");
const {
  createLedger,
  createPedidosFake,
} = require("./fluxo-fakes");
const {
  createOmsFake,
  createDocumentosSaidaFake,
} = require("./fluxo-oms-fakes");

const user = { id: 7, company_id: 1 };
const motoristaUser = { id: 9, company_id: 1, name: "Carlos" };

let ledger;
let pedidos;
let oms;
let docs;
let restores;

beforeEach(() => {
  ledger = createLedger();
  pedidos = createPedidosFake(ledger);
  oms = createOmsFake();
  docs = createDocumentosSaidaFake();
  restores = [pedidos.install(), oms.install(), docs.install()];
});

afterEach(() => {
  while (restores.length) restores.pop()();
});

function seedPedidoPronto({ pedidoId, cliente, priority, dueDate, endereco }) {
  pedidos.seed(
    {
      id: pedidoId,
      title: `Pedido ${pedidoId}`,
      cliente,
      priority,
      due_date: dueDate,
      status_pagamento: "Pendente",
    },
    [{ product_id: 11, product_name: "Bolo", quantity: 2, price: 20 }],
  );
  const doc = docs.seed({ pedido_id: pedidoId, status: "EMITIDO" });
  return oms.seedPronto({
    documento_saida_id: doc.id,
    pedido_id: pedidoId,
    data_emissao: "2026-12-09",
    title: `Pedido ${pedidoId}`,
    cliente,
    priority,
    due_date: dueDate,
    endereco_entrega: endereco || null,
  });
}

// ---------------------------------------------------------------------------
// Domínio puro
// ---------------------------------------------------------------------------

test("expedição: transições válidas e inválidas da state machine", () => {
  assert.equal(STATUS_ENTREGA.length, 6);
  assert.equal(podeTransicionarEntrega("AGENDADO", "SEPARADO"), true);
  assert.equal(podeTransicionarEntrega("SEPARADO", "CARREGADO"), true);
  assert.equal(podeTransicionarEntrega("CARREGADO", "EM_ROTA"), true);
  assert.equal(podeTransicionarEntrega("EM_ROTA", "ENTREGUE"), true);
  assert.equal(podeTransicionarEntrega("EM_ROTA", "CANCELADO"), true);
  assert.equal(podeTransicionarEntrega("AGENDADO", "ENTREGUE"), false);
  assert.equal(podeTransicionarEntrega("AGENDADO", "EM_ROTA"), false);
  assert.equal(podeTransicionarEntrega("ENTREGUE", "CANCELADO"), false);
  assert.equal(podeTransicionarEntrega("CANCELADO", "AGENDADO"), false);
  assert.deepEqual(transicoesPermitidasEntrega("EM_ROTA"), ["ENTREGUE", "CANCELADO"]);
  assert.deepEqual(transicoesPermitidasEntrega("ENTREGUE"), []);
});

test("montarRota ordena por prazo e prioridade e numera as paradas", () => {
  const rota = montarRota([
    { pedido_id: 3, due_date: "2026-12-12", priority: "normal" },
    { pedido_id: 1, due_date: "2026-12-10", priority: "normal" },
    { pedido_id: 2, due_date: "2026-12-10", priority: "high" },
    { pedido_id: 4, due_date: null, priority: "high" },
  ]);
  assert.deepEqual(
    rota.map((p) => [p.pedido_id, p.posicao]),
    [
      [2, 1],
      [1, 2],
      [3, 3],
      [4, 4],
    ],
  );
});

test("anexarParadasAosProntos usa a parada ativa mais recente", () => {
  const prontos = [
    { documento_saida_id: 601, pedido_id: 100 },
    { documento_saida_id: 602, pedido_id: 101 },
  ];
  const paradas = [
    { id: 1, documento_saida_id: 601, rota_id: 10, posicao: 1, status_entrega: "SEPARADO" },
    { id: 2, documento_saida_id: 601, rota_id: 11, posicao: 2, status_entrega: "EM_ROTA" },
  ];
  const agenda = anexarParadasAosProntos(prontos, paradas);
  assert.equal(agenda[0].status_entrega, "EM_ROTA");
  assert.equal(agenda[0].rota_id, 11);
  assert.equal(agenda[0].posicao, 2);
  assert.equal(agenda[1].status_entrega, "AGENDADO");
  assert.equal(agenda[1].rota_id, null);
});

test("mapa: embed OSM e links Google Maps sem chave de API", () => {
  const embed = buildOsmEmbedUrl({
    marcadores: [
      { latitude: -23.55, longitude: -46.63 },
      { latitude: -23.56, longitude: -46.64 },
    ],
  });
  assert.match(embed, /openstreetmap\.org\/export\/embed\.html\?bbox=/);
  assert.doesNotMatch(embed, /key=/);

  const rotaUrl = buildGoogleMapsRouteUrl([
    { endereco: "Rua A, 100, São Paulo" },
    { endereco: "Rua B, 200, São Paulo" },
  ]);
  assert.match(rotaUrl, /google\.com\/maps\/dir\/\?api=1/);
  assert.doesNotMatch(rotaUrl, /key=/);
  assert.match(rotaUrl, /destination=/);

  const navegacao = buildGoogleMapsNavegacaoUrl({ endereco: "Rua A, 100" });
  assert.match(navegacao, /google\.com\/maps\/dir\/\?api=1/);

  assert.equal(buildGoogleMapsRouteUrl([]), null);
  assert.equal(buildGoogleMapsNavegacaoUrl({}), null);
});

// ---------------------------------------------------------------------------
// Agenda
// ---------------------------------------------------------------------------

test("agenda: pedido pronto entra AGENDADO; com parada, mostra o status", async () => {
  seedPedidoPronto({
    pedidoId: 100,
    cliente: "Maria",
    priority: "high",
    dueDate: "2026-12-10",
    endereco: "Rua A, 100",
  });
  seedPedidoPronto({
    pedidoId: 101,
    cliente: "João",
    priority: "normal",
    dueDate: "2026-12-11",
    endereco: "Rua B, 200",
  });

  let agenda = await OmsService.agenda(user, {});
  assert.equal(agenda.total, 2);
  assert.deepEqual(
    agenda.itens.map((i) => [i.pedido_id, i.status_entrega]),
    [
      [100, "AGENDADO"],
      [101, "AGENDADO"],
    ],
  );

  const rota = await OmsService.criarRota(user, {
    data_rota: "2026-12-10",
    pedidos: [{ pedido_id: 100 }],
  });
  assert.equal(rota.paradas.length, 1);

  agenda = await OmsService.agenda(user, {});
  const item100 = agenda.itens.find((i) => i.pedido_id === 100);
  assert.equal(item100.status_entrega, "AGENDADO");
  assert.equal(item100.rota_id, rota.id);

  agenda = await OmsService.agenda(user, { status_entrega: "AGENDADO" });
  assert.equal(agenda.total, 2);
});

// ---------------------------------------------------------------------------
// Rotas
// ---------------------------------------------------------------------------

test("criarRota monta a rota por pedido pronto, na ordem certa", async () => {
  seedPedidoPronto({ pedidoId: 100, cliente: "Maria", priority: "normal", dueDate: "2026-12-12", endereco: "Rua A, 100" });
  seedPedidoPronto({ pedidoId: 101, cliente: "João", priority: "high", dueDate: "2026-12-10", endereco: "Rua B, 200" });
  seedPedidoPronto({ pedidoId: 102, cliente: "Ana", priority: "normal", dueDate: "2026-12-10", endereco: "Rua C, 300" });

  const rota = await OmsService.criarRota(user, {
    data_rota: "2026-12-10",
    nome: "Rota manhã",
    pedidos: [{ pedido_id: 100 }, { pedido_id: 101 }, { pedido_id: 102 }],
  });

  assert.equal(rota.status, "PLANEJADA");
  assert.deepEqual(
    rota.paradas.map((p) => [p.pedido_id, p.posicao, p.status_entrega]),
    [
      [101, 1, "AGENDADO"],
      [102, 2, "AGENDADO"],
      [100, 3, "AGENDADO"],
    ],
  );
  // Endereço veio da agenda (snapshot na parada).
  assert.equal(rota.paradas[0].endereco, "Rua B, 200");
  assert.equal(rota.paradas[0].data_entrega_prevista, "2026-12-10");
});

test("criarRota bloqueia pedido sem doc. saída e pedido já em rota ativa", async () => {
  seedPedidoPronto({ pedidoId: 100, cliente: "Maria", priority: "normal", dueDate: "2026-12-10" });
  pedidos.seed(
    { id: 103, title: "Pedido 103", cliente: "Sem saída", priority: "normal", due_date: "2026-12-10" },
    [{ product_id: 11, product_name: "Bolo", quantity: 1, price: 20 }],
  );

  await assert.rejects(
    () => OmsService.criarRota(user, { data_rota: "2026-12-10", pedidos: [{ pedido_id: 103 }] }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /sem doc\. saída emitido/);
      return true;
    },
  );

  await OmsService.criarRota(user, {
    data_rota: "2026-12-10",
    pedidos: [{ pedido_id: 100 }],
  });
  await assert.rejects(
    () => OmsService.criarRota(user, { data_rota: "2026-12-11", pedidos: [{ pedido_id: 100 }] }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /já está na rota/);
      return true;
    },
  );
});

test("criarRota com montar_da_agenda inclui os prontos aguardando rota", async () => {
  seedPedidoPronto({ pedidoId: 100, cliente: "Maria", priority: "normal", dueDate: "2026-12-10" });
  seedPedidoPronto({ pedidoId: 101, cliente: "João", priority: "normal", dueDate: "2026-12-11" });

  const rota = await OmsService.criarRota(user, {
    data_rota: "2026-12-10",
    montar_da_agenda: true,
  });
  assert.equal(rota.paradas.length, 2);

  // Segunda montagem: nada aguardando rota.
  await assert.rejects(
    () => OmsService.criarRota(user, { data_rota: "2026-12-10", montar_da_agenda: true }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /ao menos um pedido pronto/);
      return true;
    },
  );
});

// ---------------------------------------------------------------------------
// Separação e expedição
// ---------------------------------------------------------------------------

async function rotaComDoisPedidos() {
  seedPedidoPronto({ pedidoId: 100, cliente: "Maria", priority: "high", dueDate: "2026-12-10", endereco: "Rua A, 100" });
  seedPedidoPronto({ pedidoId: 101, cliente: "João", priority: "normal", dueDate: "2026-12-11", endereco: "Rua B, 200" });
  return OmsService.criarRota(user, {
    data_rota: "2026-12-10",
    pedidos: [{ pedido_id: 100 }, { pedido_id: 101 }],
  });
}

test("separação: abrir, iniciar e concluir move as paradas para SEPARADO", async () => {
  const rota = await rotaComDoisPedidos();

  const ordem = await OmsService.criarOrdemSeparacao(user, rota.id, {});
  assert.equal(ordem.status, "ABERTA");
  assert.equal(ordem.itens.length, 2);
  assert.deepEqual(
    ordem.itens.map((i) => [i.pedido_id, Number(i.quantidade), Number(i.quantidade_separada)]),
    [
      [100, 2, 0],
      [101, 2, 0],
    ],
  );

  // Só uma ordem em aberto por rota.
  await assert.rejects(
    () => OmsService.criarOrdemSeparacao(user, rota.id, {}),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /já tem uma ordem de separação em aberto/);
      return true;
    },
  );

  const iniciada = await OmsService.iniciarSeparacao(user, ordem.id);
  assert.equal(iniciada.status, "EM_SEPARACAO");

  // Quantidade separada maior que a pedida bloqueia.
  await assert.rejects(
    () =>
      OmsService.concluirSeparacao(user, ordem.id, {
        itens: [{ id: ordem.itens[0].id, quantidade_separada: 99 }],
      }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /quantidade_separada inválida/);
      return true;
    },
  );

  const concluida = await OmsService.concluirSeparacao(user, ordem.id, {});
  assert.equal(concluida.status, "SEPARADA");
  assert.ok(concluida.itens.every((i) => Number(i.quantidade_separada) === Number(i.quantidade)));

  const detalhe = await OmsService.getRota(user, rota.id);
  assert.deepEqual(
    detalhe.paradas.map((p) => p.status_entrega),
    ["SEPARADO", "SEPARADO"],
  );
});

test("expedição: avanço SEPARADO → CARREGADO → EM_ROTA → ENTREGUE conclui a rota", async () => {
  const rota = await rotaComDoisPedidos();
  const ordem = await OmsService.criarOrdemSeparacao(user, rota.id, {});
  await OmsService.iniciarSeparacao(user, ordem.id);
  await OmsService.concluirSeparacao(user, ordem.id, {});
  const detalhe = await OmsService.getRota(user, rota.id);
  const [parada1, parada2] = detalhe.paradas;

  // Pular etapa bloqueia.
  await assert.rejects(
    () =>
      OmsService.atualizarEntrega(user, rota.id, parada1.id, { status: "ENTREGUE" }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /não pode ir para ENTREGUE/);
      return true;
    },
  );

  await OmsService.atualizarEntrega(user, rota.id, parada1.id, { status: "CARREGADO" });
  let rotaAtual = await OmsService.getRota(user, rota.id);
  assert.equal(rotaAtual.status, "EM_ANDAMENTO");

  await OmsService.atualizarEntrega(user, rota.id, parada1.id, { status: "EM_ROTA" });
  const entregue = await OmsService.atualizarEntrega(user, rota.id, parada1.id, { status: "ENTREGUE" });
  assert.equal(entregue.status_entrega, "ENTREGUE");
  assert.ok(entregue.entregue_em);

  // Rota só conclui quando TODAS as paradas encerram.
  rotaAtual = await OmsService.getRota(user, rota.id);
  assert.equal(rotaAtual.status, "EM_ANDAMENTO");

  await OmsService.atualizarEntrega(user, rota.id, parada2.id, { status: "CARREGADO" });
  await OmsService.atualizarEntrega(user, rota.id, parada2.id, { status: "EM_ROTA" });
  await OmsService.atualizarEntrega(user, rota.id, parada2.id, { status: "ENTREGUE" });
  rotaAtual = await OmsService.getRota(user, rota.id);
  assert.equal(rotaAtual.status, "CONCLUIDA");
});

test("expedição: cancelar em rota exige motivo", async () => {
  const rota = await rotaComDoisPedidos();
  const ordem = await OmsService.criarOrdemSeparacao(user, rota.id, {});
  await OmsService.iniciarSeparacao(user, ordem.id);
  await OmsService.concluirSeparacao(user, ordem.id, {});
  const detalhe = await OmsService.getRota(user, rota.id);
  const parada = detalhe.paradas[0];

  await OmsService.atualizarEntrega(user, rota.id, parada.id, { status: "CARREGADO" });
  await OmsService.atualizarEntrega(user, rota.id, parada.id, { status: "EM_ROTA" });

  await assert.rejects(
    () => OmsService.atualizarEntrega(user, rota.id, parada.id, { status: "CANCELADO" }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /exige observacao/);
      return true;
    },
  );

  const cancelada = await OmsService.atualizarEntrega(user, rota.id, parada.id, {
    status: "CANCELADO",
    observacao: "Cliente ausente",
  });
  assert.equal(cancelada.status_entrega, "CANCELADO");
  assert.equal(cancelada.observacao, "Cliente ausente");
});

// ---------------------------------------------------------------------------
// Monitor e app do motorista
// ---------------------------------------------------------------------------

test("monitor: resumo por status e prontos aguardando rota", async () => {
  seedPedidoPronto({ pedidoId: 100, cliente: "Maria", priority: "normal", dueDate: "2026-12-10" });
  seedPedidoPronto({ pedidoId: 101, cliente: "João", priority: "normal", dueDate: "2026-12-11" });
  await OmsService.criarRota(user, {
    data_rota: "2026-12-10",
    pedidos: [{ pedido_id: 100 }],
  });

  const monitor = await OmsService.monitor(user);
  assert.equal(monitor.total_prontos, 2);
  assert.equal(monitor.aguardando_rota, 1);
  assert.equal(monitor.resumo.AGENDADO, 1);
  assert.equal(monitor.rotas_ativas.length, 1);
});

test("rotaDoMotorista: sem vínculo dá 404; com vínculo devolve a rota com mapa", async () => {
  await assert.rejects(
    () => OmsService.rotaDoMotorista(motoristaUser),
    (err) => {
      assert.equal(err.statusCode, 404);
      assert.match(err.message, /sem motorista vinculado/);
      return true;
    },
  );

  const motorista = await OmsService.createMotorista(motoristaUser, {
    nome: "Carlos",
    usuario_id: motoristaUser.id,
  });
  seedPedidoPronto({ pedidoId: 100, cliente: "Maria", priority: "high", dueDate: "2026-12-10", endereco: "Rua A, 100" });
  seedPedidoPronto({ pedidoId: 101, cliente: "João", priority: "normal", dueDate: "2026-12-11", endereco: "Rua B, 200" });
  const rota = await OmsService.criarRota(user, {
    data_rota: "2026-12-10",
    motorista_id: motorista.id,
    pedidos: [{ pedido_id: 100 }, { pedido_id: 101 }],
  });

  const minha = await OmsService.rotaDoMotorista(motoristaUser);
  assert.ok(minha.rota);
  assert.equal(minha.rota.id, rota.id);
  assert.match(minha.rota.mapa_osm_embed_url, /openstreetmap\.org\/export\/embed\.html/);
  assert.match(minha.rota.rota_google_maps_url, /google\.com\/maps\/dir/);
  assert.equal(minha.rota.paradas.length, 2);
  assert.ok(minha.rota.paradas.every((p) => p.navegacao_url));
});

// ---------------------------------------------------------------------------
// Cadastros base
// ---------------------------------------------------------------------------

test("zonas/áreas/pontos/veículos/motoristas: CRUD com validação de vínculo", async () => {
  const zona = await OmsService.createZona(user, { nome: "Centro", ordem: 1 });
  assert.equal(zona.nome, "Centro");
  const area = await OmsService.createArea(user, { nome: "Bairro A", zona_id: zona.id });
  assert.equal(area.zona_id, zona.id);
  await assert.rejects(
    () => OmsService.createArea(user, { nome: "Órfã", zona_id: 999 }),
    (err) => {
      assert.equal(err.statusCode, 404);
      assert.match(err.message, /Zona não encontrada/);
      return true;
    },
  );
  const ponto = await OmsService.createPonto(user, {
    nome: "Cliente Maria",
    area_id: area.id,
    endereco: "Rua A, 100",
    latitude: -23.55,
    longitude: -46.63,
  });
  assert.equal(ponto.endereco, "Rua A, 100");

  const veiculo = await OmsService.createVeiculo(user, { placa: "abc1d23", modelo: "Fiorino" });
  assert.equal(veiculo.placa, "ABC1D23");
  const motorista = await OmsService.createMotorista(user, {
    nome: "Carlos",
    veiculo_id: veiculo.id,
    usuario_id: 9,
  });
  assert.equal(motorista.veiculo_id, veiculo.id);

  const removido = await OmsService.removeZona(user, zona.id);
  assert.deepEqual(removido, { ok: true });
  await assert.rejects(
    () => OmsService.getZona(user, zona.id),
    (err) => {
      assert.equal(err.statusCode, 404);
      return true;
    },
  );
});
