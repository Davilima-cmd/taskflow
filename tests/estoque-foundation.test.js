const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeProdutoPayload,
  buildStockSummary,
} = require("../server/modules/estoque/service");

test("normalizeProdutoPayload preserves ERP stock values", () => {
  const result = normalizeProdutoPayload({
    nome: " Café ",
    unidade: "KG",
    status: "ativo",
    sku: "CF-001",
    preco_custo: "12.50",
    preco_venda: "20.00",
    estoque_minimo: "5",
    observacoes: " café premium ",
  });

  assert.equal(result.nome, "Café");
  assert.equal(result.unidade, "KG");
  assert.equal(result.sku, "CF-001");
  assert.equal(result.preco_custo, 12.5);
  assert.equal(result.preco_venda, 20);
  assert.equal(result.estoque_minimo, 5);
  assert.equal(result.observacoes, "café premium");
});

test("buildStockSummary calculates available and reserved quantities", () => {
  const summary = buildStockSummary({
    quantity: 30,
    reserved_quantity: 7,
    available_quantity: 23,
  });

  assert.equal(summary.quantity, 30);
  assert.equal(summary.reserved_quantity, 7);
  assert.equal(summary.available_quantity, 23);
  assert.equal(summary.is_below_minimum, false);
});
