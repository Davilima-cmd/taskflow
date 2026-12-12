/**
 * Testes de fluxo — tela da cozinha (lote 2, passo 7).
 *
 * Cobre `server/modules/oms/domain.js` (ordenação/filtro da fila) e
 * `server/modules/oms/service.js` (filaCozinha, com o repositório do OMS
 * em memória): sem banco.
 *
 * Regras cobertas:
 * - a fila ordena por prioridade (alta primeiro), depois por prazo de
 *   entrega (mais próximo primeiro; sem prazo por último);
 * - filtro por prioridade, por texto (pedido/cliente) e só os prontos
 *   para entrega;
 * - destaque de atraso (prazo anterior a hoje);
 * - a resposta da fila NÃO inclui valores nem status de pagamento — o
 *   ruído de operação fica fora da tela da cozinha por construção.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { beforeEach, afterEach } = require("node:test");
const {
  ordenarFilaCozinha,
  filtrarFilaCozinha,
  estaAtrasado,
} = require("../server/modules/oms/domain");
const OmsService = require("../server/modules/oms/service");
const { createOmsFake } = require("./fluxo-oms-fakes");

const user = { id: 7, company_id: 1 };

let oms;
let restores;

beforeEach(() => {
  oms = createOmsFake();
  restores = [oms.install()];
});

afterEach(() => {
  while (restores.length) restores.pop()();
});

const FILA = [
  { id: 1, title: "Pedido 1", cliente: "Maria", priority: "normal", due_date: "2026-12-12" },
  { id: 2, title: "Pedido 2", cliente: "João", priority: "high", due_date: "2026-12-11" },
  { id: 3, title: "Pedido 3", cliente: "Ana", priority: "high", due_date: "2026-12-09" },
  { id: 4, title: "Pedido 4", cliente: "Paulo", priority: "low", due_date: "2026-12-08" },
  { id: 5, title: "Pedido 5", cliente: "Maria", priority: "normal", due_date: null },
  { id: 6, title: "Pedido 6", cliente: "Rita", priority: "normal", due_date: "2026-12-09" },
];

test("ordenarFilaCozinha: prioridade, depois prazo, depois id", () => {
  const ordenada = ordenarFilaCozinha(FILA);
  assert.deepEqual(
    ordenada.map((p) => p.id),
    [3, 2, 6, 1, 5, 4],
  );
  // A lista original não é alterada.
  assert.deepEqual(
    FILA.map((p) => p.id),
    [1, 2, 3, 4, 5, 6],
  );
});

test("filtrarFilaCozinha: por prioridade, por texto e só prontos", () => {
  const comPronto = FILA.map((p) => ({
    ...p,
    pronto_para_entrega: p.id === 2 || p.id === 6,
  }));

  assert.deepEqual(
    filtrarFilaCozinha(comPronto, { prioridade: "high" }).map((p) => p.id),
    [2, 3],
  );
  assert.deepEqual(
    filtrarFilaCozinha(comPronto, { busca: "maria" }).map((p) => p.id),
    [1, 5],
  );
  assert.deepEqual(
    filtrarFilaCozinha(comPronto, { busca: "PEDIDO 3" }).map((p) => p.id),
    [3],
  );
  assert.deepEqual(
    filtrarFilaCozinha(comPronto, { somente_prontos: true }).map((p) => p.id),
    [2, 6],
  );
  assert.deepEqual(
    filtrarFilaCozinha(comPronto, { prioridade: "high", somente_prontos: true }).map((p) => p.id),
    [2],
  );
  assert.deepEqual(filtrarFilaCozinha(comPronto, {}).map((p) => p.id), [1, 2, 3, 4, 5, 6]);
});

test("estaAtrasado: prazo anterior a hoje, por dia", () => {
  const hoje = new Date("2026-12-10T15:00:00");
  assert.equal(estaAtrasado("2026-12-09", hoje), true);
  assert.equal(estaAtrasado("2026-12-10", hoje), false);
  assert.equal(estaAtrasado("2026-12-11", hoje), false);
  assert.equal(estaAtrasado(null, hoje), false);
  assert.equal(estaAtrasado("", hoje), false);
});

test("filaCozinha: ordena, filtra e não expõe valores nem pagamento", async () => {
  for (const linha of FILA) {
    oms.seedFilaCozinha({
      ...linha,
      sabor: "Chocolate",
      tamanho: "1kg",
      quantidade: 2,
      column_name: "A fazer",
      itens_count: 1,
      pronto_para_entrega: linha.id === 2 ? 1 : 0,
      // Ruído de operação presente no banco — não pode vazar na resposta.
      valor_total: 999.9,
      valor_unitario: 50,
      status_pagamento: "Pendente",
    });
  }

  const fila = await OmsService.filaCozinha(user, {});
  assert.equal(fila.total, 6);
  assert.deepEqual(
    fila.itens.map((p) => p.id),
    [3, 2, 6, 1, 5, 4],
  );
  for (const item of fila.itens) {
    assert.equal("valor_total" in item, false);
    assert.equal("valor_unitario" in item, false);
    assert.equal("status_pagamento" in item, false);
    assert.equal(typeof item.atrasado, "boolean");
    assert.equal(typeof item.pronto_para_entrega, "boolean");
  }
  assert.equal(fila.itens.find((p) => p.id === 2).pronto_para_entrega, true);
  assert.equal(fila.itens.find((p) => p.id === 1).pronto_para_entrega, false);

  const soAlta = await OmsService.filaCozinha(user, { prioridade: "high" });
  assert.deepEqual(
    soAlta.itens.map((p) => p.id),
    [3, 2],
  );

  const soProntos = await OmsService.filaCozinha(user, { somente_prontos: "1" });
  assert.deepEqual(
    soProntos.itens.map((p) => p.id),
    [2],
  );

  const busca = await OmsService.filaCozinha(user, { busca: "maria" });
  assert.deepEqual(
    busca.itens.map((p) => p.id),
    [1, 5],
  );
});
