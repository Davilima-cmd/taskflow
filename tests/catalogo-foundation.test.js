const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeCatalogoPayload,
  buildResumoCatalogo,
} = require("../server/modules/catalogo/service");

test("normalizeCatalogoPayload preserves catalog item identity and pricing", () => {
  const result = normalizeCatalogoPayload({
    name: "  Teclado USB ",
    description: "  Preto  ",
    price: "149.90",
    category: "Acessórios",
    is_active: "1",
  });

  assert.equal(result.name, "Teclado USB");
  assert.equal(result.description, "Preto");
  assert.equal(result.price, 149.9);
  assert.equal(result.category, "Acessórios");
  assert.equal(result.is_active, 1);
});

test("buildResumoCatalogo aggregates catalog totals and categories", () => {
  const summary = buildResumoCatalogo({
    total: 45,
    ativos: 38,
    inativos: 7,
    categorias: 12,
    valor_total: 12450.5,
  });

  assert.equal(summary.total, 45);
  assert.equal(summary.ativos, 38);
  assert.equal(summary.inativos, 7);
  assert.equal(summary.categorias, 12);
  assert.equal(summary.valor_total, 12450.5);
});
