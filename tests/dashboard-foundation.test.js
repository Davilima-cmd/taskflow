const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeDashboardKpis,
  buildDashboardSummary,
} = require("../server/modules/dashboard/service");

test("normalizeDashboardKpis keeps KPI metrics and arrays in a consistent shape", () => {
  const result = normalizeDashboardKpis({
    todaySales: "1250.5",
    todayCount: "8",
    monthSales: "34500",
    monthCount: "120",
    ordersByStatus: [{ status: "PENDENTE", total: "5" }],
    financeAlerts: [{ type: "RECEITA", status: "ATRASADO", total: "300" }],
    salesBySeller: [{ seller: "Maria", total: "900" }],
    salesByPayment: [{ metodo: "PIX", total: "680" }],
    selfService: {
      totalOrders: "14",
      receipts: [{ status: "PAGO", total: 4 }],
    },
  });

  assert.equal(result.todaySales, 1250.5);
  assert.equal(result.todayCount, 8);
  assert.equal(result.monthSales, 34500);
  assert.equal(result.monthCount, 120);
  assert.equal(result.ordersByStatus[0].total, 5);
  assert.equal(result.financeAlerts[0].total, 300);
  assert.equal(result.salesBySeller[0].total, 900);
  assert.equal(result.salesByPayment[0].total, 680);
  assert.equal(result.selfService.totalOrders, 14);
});

test("buildDashboardSummary aggregates totals and statuses for the reporting layer", () => {
  const summary = buildDashboardSummary({
    totalVendas: "4200",
    totalPedidos: "17",
    faturamentoMes: "12340.5",
    pendentes: "4",
    alemMeta: true,
  });

  assert.equal(summary.totalVendas, 4200);
  assert.equal(summary.totalPedidos, 17);
  assert.equal(summary.faturamentoMes, 12340.5);
  assert.equal(summary.pendentes, 4);
  assert.equal(summary.alemMeta, true);
});
