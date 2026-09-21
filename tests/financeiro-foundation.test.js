const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeFinanceiroPayload,
  buildResumoFinanceiro,
} = require("../server/modules/financeiro/service");

test("normalizeFinanceiroPayload keeps finance values and metadata", () => {
  const result = normalizeFinanceiroPayload({
    type: "RECEITA",
    amount: "1500.50",
    status: "PENDENTE",
    description: "  Pedido 101  ",
    payment_method: "PIX",
    category: " Vendas ",
    due_date: "2026-10-10",
  });

  assert.equal(result.type, "RECEITA");
  assert.equal(result.amount, 1500.5);
  assert.equal(result.status, "PENDENTE");
  assert.equal(result.description, "Pedido 101");
  assert.equal(result.payment_method, "PIX");
  assert.equal(result.category, "Vendas");
  assert.equal(result.due_date, "2026-10-10");
});

test("buildResumoFinanceiro aggregates totals and balance", () => {
  const summary = buildResumoFinanceiro({
    total_receivable: 5000,
    total_payable: 1800,
    receivable_pending: 2100,
    payable_pending: 700,
    overdue: 500,
  });

  assert.equal(summary.total_receivable, 5000);
  assert.equal(summary.total_payable, 1800);
  assert.equal(summary.receivable_pending, 2100);
  assert.equal(summary.payable_pending, 700);
  assert.equal(summary.overdue, 500);
  assert.equal(summary.balance, 3200);
});
