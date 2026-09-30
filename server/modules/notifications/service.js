const NotificationsRepository = require("./repository");
const {
  buildNotifications,
  buildNotificationSummary,
  clampInt,
  DEFAULT_WINDOW_DAYS,
} = require("./domain");
const { requireTenantScope } = require("../../utils/tenant");

function resolveScope(user, filters = {}) {
  return requireTenantScope(user, filters.company_id, "consultar notificações");
}

const NotificationsService = {
  /**
   * Coleta as pendências reais do ERP da empresa do usuário.
   * Cada consulta é isolada por company_id (fail-closed).
   */
  async collect(user, filters = {}) {
    const companyId = resolveScope(user, filters);
    const windowDays = clampInt(filters.days, DEFAULT_WINDOW_DAYS, 1, 90);

    const [financeiro, estoque, compras, faturamento, recebimentos, produtosParados] =
      await Promise.all([
        NotificationsRepository.financeiroEmAberto(companyId, windowDays),
        NotificationsRepository.estoqueAbaixoMinimo(companyId),
        NotificationsRepository.comprasPendentes(companyId),
        NotificationsRepository.faturamentoEmAtraso(companyId),
        NotificationsRepository.recebimentosPendentes(companyId),
        NotificationsRepository.produtosParados(companyId),
      ]);

    const alerts = buildNotifications(
      { financeiro, estoque, compras, faturamento, recebimentos, produtosParados },
      { now: new Date() },
    );

    const acks = await NotificationsRepository.listAcks(
      companyId,
      user.id,
      alerts.map((alert) => alert.key),
    );
    const readSet = new Set(acks);
    const withReadState = alerts.map((alert) => ({
      ...alert,
      read: readSet.has(alert.key),
    }));

    return {
      data: withReadState,
      summary: buildNotificationSummary(withReadState),
      janela_dias: windowDays,
      gerado_em: new Date().toISOString(),
      fontes:
        "dados reais do ERP: financial_records, products/saldos_estoque, compras, faturamentos, payment_receipts",
    };
  },

  async list(user, filters = {}) {
    const result = await this.collect(user, filters);
    if (String(filters.status || "").toLowerCase() === "nao_lidas") {
      const data = result.data.filter((alert) => !alert.read);
      return { ...result, data, summary: buildNotificationSummary(data) };
    }
    return result;
  },

  async summary(user, filters = {}) {
    const result = await this.collect(user, filters);
    return {
      ...result.summary,
      janela_dias: result.janela_dias,
      gerado_em: result.gerado_em,
    };
  },

  async markRead(user, key) {
    if (!key) {
      throw Object.assign(new Error("Notificação não informada."), {
        statusCode: 400,
      });
    }
    const companyId = resolveScope(user, {});
    const result = await NotificationsRepository.ack(companyId, user.id, key);
    return { ...result, marked_at: new Date().toISOString() };
  },

  async markUnread(user, key) {
    if (!key) {
      throw Object.assign(new Error("Notificação não informada."), {
        statusCode: 400,
      });
    }
    const companyId = resolveScope(user, {});
    const removed = await NotificationsRepository.unack(companyId, user.id, key);
    return { key: String(key), read: false, removed };
  },

  async markAllRead(user, filters = {}) {
    const result = await this.collect(user, filters);
    const pending = result.data.filter((alert) => !alert.read);
    const companyId = resolveScope(user, filters);
    for (const alert of pending) {
      await NotificationsRepository.ack(companyId, user.id, alert.key);
    }
    return { marked: pending.length, total: result.summary.total };
  },

  /** Formato enxuto usado pelo painel de alertas do dashboard. */
  async alertsForUser(user) {
    const result = await this.collect(user, {});
    return {
      summary: result.summary,
      data: result.data.slice(0, 20),
      gerado_em: result.gerado_em,
    };
  },
};

module.exports = {
  ...NotificationsService,
  buildNotifications,
  buildNotificationSummary,
};
