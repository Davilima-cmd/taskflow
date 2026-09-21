const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizePedidoPayload,
  buildResumoPedido,
  resolveFinancialStatus,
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

test("resolveFinancialStatus marks paid and overdue orders correctly", () => {
  assert.equal(resolveFinancialStatus({ status_pagamento: "Pago" }), "PAGO");
  assert.equal(resolveFinancialStatus({ due_date: "2026-01-01" }), "ATRASADO");
  assert.equal(
    resolveFinancialStatus({ status_pagamento: "Pendente" }),
    "PENDENTE",
  );
});
