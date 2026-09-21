const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeCompraPayload,
  buildResumoCompras,
} = require("../server/modules/compras/service");

test("normalizeCompraPayload keeps purchase values and supplier references", () => {
  const result = normalizeCompraPayload({
    fornecedor_id: 12,
    numero: " CP-201 ",
    valor_total: "860.40",
    status: "PENDENTE",
    data_pedido: "2026-09-10",
    observacoes: " entrega em dois lotes ",
  });

  assert.equal(result.fornecedor_id, 12);
  assert.equal(result.numero, "CP-201");
  assert.equal(result.valor_total, 860.4);
  assert.equal(result.status, "PENDENTE");
  assert.equal(result.data_pedido, "2026-09-10");
  assert.equal(result.observacoes, "entrega em dois lotes");
});

test("buildResumoCompras aggregates pending and total values", () => {
  const summary = buildResumoCompras({
    total: 4200,
    pendente: 1800,
    recebido: 1600,
    atrasado: 800,
  });

  assert.equal(summary.total, 4200);
  assert.equal(summary.pendente, 1800);
  assert.equal(summary.recebido, 1600);
  assert.equal(summary.atrasado, 800);
  assert.equal(summary.em_aberto, 2600);
});
