/**
 * Testes de fundação — pedidos (`server/modules/pedidos/service.js`).
 *
 * Antes chamado `tests/oms-foundation.test.js`: o nome mentia — o arquivo
 * sempre testou funções de pedidos, nunca o OMS (que tem os próprios
 * testes de fluxo em `fluxo-oms.test.js`). Renomeado na reconciliação.
 *
 * O teste de `resolveFinancialStatus` foi removido junto com a função:
 * ela duplicava `resolveStatus` (financeiro/service.js) com regra
 * divergente (marcava PAGO por "concluído/entregue" ou coluna do kanban)
 * e nenhum chamador de produção a usava.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const PedidosService = require("../server/modules/pedidos/service");
const {
  normalizePedidoPayload,
  buildResumoPedido,
} = require("../server/modules/pedidos/service");

test("normalizePedidoPayload keeps order values and customer data consistent", () => {
  const result = normalizePedidoPayload({
    title: " Pedido 104 ",
    customer_name: " Maria ",
    quantidade: "3",
    valor_unitario: "42.50",
    valor_total: "127.50",
    status_pagamento: "pendente",
    due_date: "2026-09-20",
  });

  assert.equal(result.title, "Pedido 104");
  assert.equal(result.customer_name, "Maria");
  assert.equal(result.quantidade, 3);
  assert.equal(result.valor_unitario, 42.5);
  assert.equal(result.valor_total, 127.5);
  assert.equal(result.status_pagamento, "PENDENTE");
  assert.equal(result.due_date, "2026-09-20");
});

test("buildResumoPedido aggregates order totals by status", () => {
  const summary = buildResumoPedido({
    total: 6400,
    pagos: 2600,
    pendentes: 2400,
    atrasados: 1400,
  });

  assert.equal(summary.total, 6400);
  assert.equal(summary.pagos, 2600);
  assert.equal(summary.pendentes, 2400);
  assert.equal(summary.atrasados, 1400);
  assert.equal(summary.em_aberto, 3800);
});

test("summary consulta o banco (não devolve os filtros)", async () => {
  // Reconciliação: o `summary` antigo montava o resumo a partir dos
  // `filters` da requisição — devolvia o que o chamador mandava. Agora
  // ele lê `PedidosRepository.summary` (COUNT por status no banco).
  // Este teste cobre a fiação (o SQL em si só roda com banco).
  const PedidosRepository = require("../server/modules/pedidos/repository");
  const original = PedidosRepository.summary;
  PedidosRepository.summary = async () => ({
    total: 10,
    pagos: 3,
    pendentes: 5,
    atrasados: 2,
  });
  try {
    const result = await PedidosService.summary(
      { company_id: 1 },
      { total: 999, pagos: 999, pendentes: 999, atrasados: 999 },
    );
    assert.equal(result.total, 10);
    assert.equal(result.pagos, 3);
    assert.equal(result.pendentes, 5);
    assert.equal(result.atrasados, 2);
    assert.equal(result.em_aberto, 7);
  } finally {
    if (original === undefined) delete PedidosRepository.summary;
    else PedidosRepository.summary = original;
  }
});
