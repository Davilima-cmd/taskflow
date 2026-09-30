const NotificationsRepository = require("./repository");
const { requireTenantScope } = require("../../utils/tenant");

const SEVERITY_ORDER = { critico: 0, atencao: 1, informativo: 2 };
const DEFAULT_WINDOW_DAYS = 7;

function clampInt(value, fallback, min, max) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

function startOfDay(date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function formatDate(value) {
  if (!value) return "sem data";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "sem data";
  return date.toLocaleDateString("pt-BR");
}

function formatCurrency(value) {
  const number = Number(value || 0);
  return number.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

/**
 * Constrói a lista de notificações a partir de dados REAIS do ERP.
 * Função pura (sem banco) para permitir teste unitário direto.
 */
function buildNotifications(raw = {}, options = {}) {
  const now = options.now ? new Date(options.now) : new Date();
  const today = startOfDay(now);
  const alerts = [];

  (raw.financeiro || []).forEach((item) => {
    const dueDate = item.due_date ? new Date(item.due_date) : null;
    const overdue = Boolean(dueDate) && dueDate < today;
    const isPayable = String(item.type || "").toUpperCase() === "DESPESA";
    const kind = isPayable ? "a pagar" : "a receber";
    alerts.push({
      key: `financeiro:${overdue ? "vencido" : "vence"}:${item.id}`,
      severity: overdue ? "critico" : "atencao",
      category: "financeiro",
      module: "financeiro",
      entity: "financial_records",
      entity_id: String(item.id),
      title: overdue ? `Conta ${kind} vencida` : `Conta ${kind} a vencer`,
      message: `${item.description || `Título #${item.id}`} — vencimento ${formatDate(dueDate)} (${formatCurrency(item.amount)}).`,
      value: Number(item.amount || 0),
      due_date: item.due_date || null,
      link: "/financeiro",
    });
  });

  (raw.estoque || []).forEach((item) => {
    const disponivel = Number(item.disponivel || 0);
    const minimo = Number(item.estoque_minimo || 0);
    alerts.push({
      key: `estoque:minimo:${item.id}`,
      severity: disponivel <= 0 ? "critico" : "atencao",
      category: "estoque",
      module: "estoque",
      entity: "products",
      entity_id: String(item.id),
      title: disponivel <= 0 ? "Produto sem saldo disponível" : "Produto abaixo do estoque mínimo",
      message: `${item.name}: disponível ${disponivel} (mínimo ${minimo}).`,
      value: disponivel,
      link: "/catalogo",
    });
  });

  (raw.compras || []).forEach((item) => {
    alerts.push({
      key: `compras:pendente:${item.id}`,
      severity: "atencao",
      category: "compras",
      module: "compras",
      entity: "compras",
      entity_id: String(item.id),
      title: "Compra pendente de recebimento",
      message: `Compra ${item.numero || `#${item.id}`} (${formatCurrency(item.valor_total)}) aguardando recebimento desde ${formatDate(item.data_pedido)}.`,
      value: Number(item.valor_total || 0),
      link: "/pedidos",
    });
  });

  (raw.faturamento || []).forEach((item) => {
    alerts.push({
      key: `faturamento:atrasado:${item.id}`,
      severity: "critico",
      category: "faturamento",
      module: "faturamento",
      entity: "faturamentos",
      entity_id: String(item.id),
      title: "Faturamento em atraso",
      message: `${item.cliente || "Cliente"} — ${item.documento || `fatura #${item.id}`} venceu em ${formatDate(item.vencimento)} (${formatCurrency(item.valor_total)}).`,
      value: Number(item.valor_total || 0),
      due_date: item.vencimento || null,
      link: "/financeiro",
    });
  });

  (raw.recebimentos || []).forEach((item) => {
    alerts.push({
      key: `autoatendimento:comprovante:${item.id}`,
      severity: "atencao",
      category: "autoatendimento",
      module: "autoatendimento",
      entity: "payment_receipts",
      entity_id: String(item.id),
      title: "Comprovante de pagamento aguardando validação",
      message: `${item.customer_name || "Cliente"} — pedido #${item.order_id} enviado em ${formatDate(item.created_at)}.`,
      link: "/autoatendimento",
    });
  });

  (raw.produtosParados || []).forEach((item) => {
    alerts.push({
      key: `estoque:parado:${item.id}`,
      severity: "informativo",
      category: "estoque",
      module: "estoque",
      entity: "products",
      entity_id: String(item.id),
      title: "Produto sem giro",
      message: `${item.name}: ${Number(item.disponivel || 0)} em estoque e sem vendas registradas no período analisado (última venda: ${formatDate(item.ultima_venda)}).`,
      value: Number(item.disponivel || 0),
      link: "/catalogo",
    });
  });

  return alerts.sort((a, b) => {
    const bySeverity = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (bySeverity !== 0) return bySeverity;
    return String(a.key).localeCompare(String(b.key));
  });
}

function buildNotificationSummary(alerts = []) {
  const summary = {
    total: 0,
    nao_lidas: 0,
    critico: 0,
    atencao: 0,
    informativo: 0,
  };
  alerts.forEach((alert) => {
    summary.total += 1;
    if (!alert.read) summary.nao_lidas += 1;
    if (summary[alert.severity] !== undefined) summary[alert.severity] += 1;
  });
  return summary;
}

module.exports = {
  SEVERITY_ORDER,
  DEFAULT_WINDOW_DAYS,
  clampInt,
  buildNotifications,
  buildNotificationSummary,
};
