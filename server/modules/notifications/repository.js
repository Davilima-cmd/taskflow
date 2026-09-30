const db = require("../../db");
const { requireCompanyId } = require("../../utils/tenant");
const EstoqueRepository = require("../estoque/repository");

/**
 * Repositório da central de notificações.
 *
 * Filosofia: notificações NÃO são inventadas nem armazenadas em duplicidade.
 * Elas são DERIVADAS do estado real do ERP (títulos, estoque, compras,
 * faturamento, autoatendimento) e apenas o estado de "lida/dispensada" é
 * persistido, por usuário, em `notification_ack`.
 */
const NotificationsRepository = {
  async financeiroEmAberto(companyId, days = 7) {
    const scope = requireCompanyId(companyId, "consultar títulos em aberto");
    const { rows } = await db.query(
      `SELECT TOP (200) id, type, amount, status, description, due_date, category
       FROM financial_records
       WHERE deleted_at IS NULL
         AND company_id = $1
         AND paid_at IS NULL
         AND COALESCE(status, '') IN ('PENDENTE', 'ATRASADO')
         AND due_date IS NOT NULL
         AND due_date <= DATEADD(day, $2, GETDATE())
       ORDER BY due_date ASC`,
      [scope, Number(days) || 7],
    );
    return rows;
  },

  /** Delegado ao módulo de estoque: regra de disponibilidade vive lá. */
  async estoqueAbaixoMinimo(companyId) {
    return EstoqueRepository.listAbaixoMinimo(companyId);
  },

  async comprasPendentes(companyId, days = 3) {
    const scope = requireCompanyId(companyId, "consultar compras pendentes");
    const { rows } = await db.query(
      `SELECT TOP (100) id, numero, valor_total, status, data_pedido, fornecedor_id
       FROM compras
       WHERE deleted_at IS NULL
         AND company_id = $1
         AND COALESCE(status, '') IN ('PENDENTE', 'ATRASADO')
         AND COALESCE(data_pedido, created_at) <= DATEADD(day, -$2, GETDATE())
       ORDER BY data_pedido ASC`,
      [scope, Number(days) || 3],
    );
    return rows;
  },

  async faturamentoEmAtraso(companyId) {
    const scope = requireCompanyId(companyId, "consultar faturamento em atraso");
    const { rows } = await db.query(
      `SELECT TOP (100) id, cliente, documento, valor_total, status, vencimento
       FROM faturamentos
       WHERE deleted_at IS NULL
         AND company_id = $1
         AND COALESCE(status, '') IN ('PENDENTE', 'ATRASADO')
         AND vencimento IS NOT NULL
         AND vencimento < CAST(GETDATE() AS DATE)
       ORDER BY vencimento ASC`,
      [scope],
    );
    return rows;
  },

  async recebimentosPendentes(companyId) {
    const scope = requireCompanyId(companyId, "consultar comprovantes pendentes");
    const { rows } = await db.query(
      `SELECT TOP (100) id, order_id, customer_name, status, created_at
       FROM payment_receipts
       WHERE company_id = $1 AND COALESCE(status, '') = 'PENDENTE'
       ORDER BY created_at ASC`,
      [scope],
    );
    return rows;
  },
  async produtosParados(companyId, days = 90) {
    const scope = requireCompanyId(companyId, "consultar produtos parados");
    const { rows } = await db.query(
      `SELECT TOP (100) p.id, p.name,
              (COALESCE(s.quantity, 0) - COALESCE(s.reserved_quantity, 0)) AS disponivel,
              (SELECT MAX(t.created_at)
                 FROM order_items oi
                 JOIN tasks t ON t.id = oi.task_id
                WHERE oi.product_id = p.id AND t.deleted_at IS NULL) AS ultima_venda
       FROM products p
       LEFT JOIN saldos_estoque s ON s.product_id = p.id AND s.deleted_at IS NULL
       WHERE p.deleted_at IS NULL
         AND p.company_id = $1
         AND (COALESCE(s.quantity, 0) - COALESCE(s.reserved_quantity, 0)) > 0
         AND NOT EXISTS (
           SELECT 1
             FROM order_items oi
             JOIN tasks t ON t.id = oi.task_id
            WHERE oi.product_id = p.id
              AND t.deleted_at IS NULL
              AND t.created_at >= DATEADD(day, -$2, GETDATE())
         )
       ORDER BY p.name ASC`,
      [scope, Number(days) || 90],
    );
    return rows;
  },

  async listAcks(companyId, userId, keys = []) {
    const scope = requireCompanyId(companyId, "consultar notificações lidas");
    if (!keys.length) return [];
    const params = [scope, Number(userId)];
    const placeholders = keys.map((key) => {
      params.push(String(key));
      return `$${params.length}`;
    });
    const { rows } = await db.query(
      `SELECT notification_key FROM notification_ack
       WHERE company_id = $1 AND user_id = $2
         AND notification_key IN (${placeholders.join(", ")})`,
      params,
    );
    return rows.map((row) => String(row.notification_key));
  },

  async ack(companyId, userId, key) {
    const scope = requireCompanyId(companyId, "marcar notificação como lida");
    await db.query(
      `INSERT INTO notification_ack (company_id, user_id, notification_key, read_at)
       SELECT $1, $2, $3, GETDATE()
       WHERE NOT EXISTS (
         SELECT 1 FROM notification_ack
          WHERE company_id = $1 AND user_id = $2 AND notification_key = $3
       )`,
      [scope, Number(userId), String(key)],
    );
    return { key: String(key), read: true };
  },

  async unack(companyId, userId, key) {
    const scope = requireCompanyId(companyId, "reabrir notificação");
    const { rowCount } = await db.query(
      `DELETE FROM notification_ack
        WHERE company_id = $1 AND user_id = $2 AND notification_key = $3`,
      [scope, Number(userId), String(key)],
    );
    return rowCount > 0;
  },
};

module.exports = NotificationsRepository;
