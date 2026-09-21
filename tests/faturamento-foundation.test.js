const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeFaturamentoPayload,
  buildResumoFaturamento,
} = require("../server/modules/faturamento/service");

test("normalizeFaturamentoPayload keeps billing values and customer info", () => {
  const result = normalizeFaturamentoPayload({
    cliente: " Maria Souza ",
    documento: "ABC-123",
    valor_total: "1500.00",
    status: "PENDENTE",
    vencimento: "2026-10-10",
    observacoes: " entrega via loja ",
  });

  assert.equal(result.cliente, "Maria Souza");
  assert.equal(result.documento, "ABC-123");
  assert.equal(result.valor_total, 1500);
  assert.equal(result.status, "PENDENTE");
  assert.equal(result.vencimento, "2026-10-10");
  assert.equal(result.observacoes, "entrega via loja");
});

test("buildResumoFaturamento aggregates pending values", () => {
  const summary = buildResumoFaturamento({
    total: 5000,
    pendente: 1800,
    pago: 2200,
    atrasado: 1000,
  });

  assert.equal(summary.total, 5000);
  assert.equal(summary.pendente, 1800);
  assert.equal(summary.pago, 2200);
  assert.equal(summary.atrasado, 1000);
  assert.equal(summary.em_aberto, 1800 + 1000);
});
