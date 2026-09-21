const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizePdvPayload,
  buildResumoPdv,
} = require("../server/modules/pdv/service");

test("normalizePdvPayload preserves customer, quantity and payment state", () => {
  const result = normalizePdvPayload({
    customer_name: " Maria ",
    seller_name: " João ",
    forma_pagamento: "pix",
    status_pagamento: "pendente",
    items: [
      { product_id: 7, quantity: "2", price: "39.90" },
      { product_id: 8, quantity: "1", price: "59.90" },
    ],
  });

  assert.equal(result.customer_name, "Maria");
  assert.equal(result.seller_name, "João");
  assert.equal(result.forma_pagamento, "pix");
  assert.equal(result.status_pagamento, "PENDENTE");
  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].quantity, 2);
  assert.equal(result.items[0].price, 39.9);
});

test("buildResumoPdv sums totals and outstanding values", () => {
  const summary = buildResumoPdv({
    total: 6400,
    recebido: 4200,
    pendente: 1400,
    count: 18,
  });

  assert.equal(summary.total, 6400);
  assert.equal(summary.recebido, 4200);
  assert.equal(summary.pendente, 1400);
  assert.equal(summary.count, 18);
  assert.equal(summary.em_aberto, 1400);
});
