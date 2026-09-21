const DashboardRepository = require("./repository");

function normalizeDashboardKpis(payload = {}) {
  const ordersByStatus = Array.isArray(payload.ordersByStatus)
    ? payload.ordersByStatus.map((item) => ({
        ...item,
        total: Number(item?.total ?? 0),
      }))
    : [];

  const financeAlerts = Array.isArray(payload.financeAlerts)
    ? payload.financeAlerts.map((item) => ({
        ...item,
        total: Number(item?.total ?? 0),
      }))
    : [];

  const salesBySeller = Array.isArray(payload.salesBySeller)
    ? payload.salesBySeller.map((item) => ({
        ...item,
        total: Number(item?.total ?? 0),
      }))
    : [];

  const salesByPayment = Array.isArray(payload.salesByPayment)
    ? payload.salesByPayment.map((item) => ({
        ...item,
        total: Number(item?.total ?? 0),
      }))
    : [];

  const selfService =
    payload.selfService && typeof payload.selfService === "object"
      ? {
          ...payload.selfService,
          totalOrders: Number(payload.selfService.totalOrders ?? 0),
          receipts: Array.isArray(payload.selfService.receipts)
            ? payload.selfService.receipts.map((item) => ({
                ...item,
                total: Number(item?.total ?? 0),
              }))
            : [],
        }
      : { totalOrders: 0, receipts: [] };

  return {
    todaySales: Number(payload.todaySales ?? 0),
    todayCount: Number(payload.todayCount ?? 0),
    monthSales: Number(payload.monthSales ?? 0),
    monthCount: Number(payload.monthCount ?? 0),
    ordersByStatus,
    financeAlerts,
    salesBySeller,
    salesByPayment,
    selfService,
  };
}

function buildDashboardSummary(payload = {}) {
  return {
    totalVendas: Number(payload.totalVendas ?? payload.total_vendas ?? 0),
    totalPedidos: Number(payload.totalPedidos ?? payload.total_pedidos ?? 0),
    faturamentoMes: Number(
      payload.faturamentoMes ?? payload.faturamento_mes ?? 0,
    ),
    pendentes: Number(payload.pendentes ?? 0),
    alemMeta: Boolean(payload.alemMeta ?? payload.alem_meta ?? false),
  };
}

const DashboardService = {
  async kpis(user) {
    const companyId = user && user.company_id ? user.company_id : null;

    const [today, month, byStatus, alerts, bySeller, byPayment, selfService] =
      await Promise.all([
        DashboardRepository.todaySales(companyId),
        DashboardRepository.monthSales(companyId),
        DashboardRepository.ordersByStatus(companyId),
        DashboardRepository.financeAlerts(companyId),
        DashboardRepository.salesBySeller(companyId),
        DashboardRepository.salesByPayment(companyId),
        DashboardRepository.selfServiceSummary(companyId),
      ]);

    return {
      todaySales: Number(today?.total || 0),
      todayCount: Number(today?.count || 0),
      monthSales: Number(month?.total || 0),
      monthCount: Number(month?.count || 0),
      ordersByStatus: Array.isArray(byStatus) ? byStatus : [],
      financeAlerts: Array.isArray(alerts) ? alerts : [],
      salesBySeller: Array.isArray(bySeller) ? bySeller : [],
      salesByPayment: Array.isArray(byPayment) ? byPayment : [],
      selfService: selfService || { totalOrders: 0, receipts: [] },
    };
  },

  async recentSales(user, limit) {
    const companyId = user && user.company_id ? user.company_id : null;
    const rows = await DashboardRepository.recentSales(companyId, limit);
    return Array.isArray(rows) ? rows : [];
  },
};

module.exports = {
  ...DashboardService,
  normalizeDashboardKpis,
  buildDashboardSummary,
};
