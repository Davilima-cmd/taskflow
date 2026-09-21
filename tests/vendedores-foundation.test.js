const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeVendedorPayload,
  buildResumoVendedores,
} = require("../server/modules/vendedores/service");

test("normalizeVendedorPayload keeps seller identity and commission data", () => {
  const result = normalizeVendedorPayload({
    name: "  Carlos ",
    phone: " 11988887777 ",
    email: " CARLOS@TEST.COM ",
    commission_rate: "7.5",
    is_active: "0",
  });

  assert.equal(result.name, "Carlos");
  assert.equal(result.phone, "11988887777");
  assert.equal(result.email, "carlos@test.com");
  assert.equal(result.commission_rate, 7.5);
  assert.equal(result.is_active, 0);
});

test("buildResumoVendedores aggregates sales and active sellers", () => {
  const summary = buildResumoVendedores({
    total: 9,
    ativos: 7,
    inativos: 2,
    comissao_total: 3400,
  });

  assert.equal(summary.total, 9);
  assert.equal(summary.ativos, 7);
  assert.equal(summary.inativos, 2);
  assert.equal(summary.comissao_total, 3400);
  assert.equal(summary.ativos_total, 7);
});
