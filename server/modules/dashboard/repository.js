const db = require("../../db");

// ?????????????????????????????????????????????????????????????????????????
// ?? M?DULO DASHBOARD ? M?tricas e Indicadores em tempo real
// ?????????????????????????????????????????????????????????????????????????
const DashboardRepository = {
  _company(companyId) {
    if (!companyId) return { clause: "", params: [] };
    return { clause: " AND company_id = $1", params: [companyId] };
  },

  async todaySales(companyId) {
    const { clause, params } = this._company(companyId);
    const p = [new Date().toISOString().slice(0, 10)];
    p.push(...params);
    let sqlText = `SELECT COALESCE(SUM(valor_total),0) AS total, COUNT(id) AS count
      FROM tasks
      WHERE DATE(created_at) = $1 AND deleted_at IS NULL${clause}`;
    const { rows } = await db.query(sqlText, p);
    return rows[0] || { total: 0, count: 0 };
  },

  async monthSales(companyId) {
    const { clause, params } = this._company(companyId);
    const p = [new Date().toISOString().slice(0, 7)];
    p.push(...params);
    const { rows } = await db.query(
      `SELECT COALESCE(SUM(valor_total),0) AS total, COUNT(id) AS count
       FROM tasks
       WHERE TO_CHAR(created_at, 'YYYY-MM') = $1 AND deleted_at IS NULL${clause}`,
      p,
    );
    return rows[0] || { total: 0, count: 0 };
  },

  async ordersByStatus(companyId) {
    const { clause, params } = this._company(companyId);
    let sqlText = `SELECT col.name AS status, COUNT(t.id) AS total
      FROM tasks t
      JOIN [columns] col ON col.id = t.column_id
      WHERE t.deleted_at IS NULL${clause}
      GROUP BY col.name ORDER BY total DESC`;
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async financeAlerts(companyId) {
    const { clause, params } = this._company(companyId);
    const { rows } = await db.query(
      `SELECT type, status, COALESCE(SUM(amount),0) AS total, COUNT(id) AS count
       FROM financial_records
       WHERE deleted_at IS NULL AND status IN ('PENDENTE','ATRASADO')
         AND due_date <= DATEADD(day, 7, GETDATE())${clause}
       GROUP BY type, status ORDER BY type, status`,
      params,
    );
    return rows;
  },

  async salesBySeller(companyId) {
    const { clause, params } = this._company(companyId);
    let sqlText = `SELECT COALESCE(s.name, 'Sem vendedor') AS seller,
        COUNT(t.id) AS total_orders, COALESCE(SUM(t.valor_total),0) AS total
      FROM tasks t
      LEFT JOIN sellers s ON s.id = t.seller_id
      WHERE t.deleted_at IS NULL${clause}
      GROUP BY s.name ORDER BY total DESC`;
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async salesByPayment(companyId) {
    const { clause, params } = this._company(companyId);
    let sqlText = `SELECT COALESCE(NULLIF(forma_pagamento,''), 'No informado') AS metodo,
        COUNT(id) AS qtd, COALESCE(SUM(valor_total),0) AS total
      FROM tasks
      WHERE deleted_at IS NULL${clause}
      GROUP BY forma_pagamento ORDER BY total DESC`;
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async recentSales(companyId, limit = 6) {
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 6, 1), 50);
    const companyClause = companyId ? " AND t.company_id = $2" : "";
    const p = companyId ? [safeLimit, companyId] : [safeLimit];
    let sqlText = `SELECT t.id, t.title, t.cliente, t.valor_total, t.forma_pagamento,
        t.status_pagamento, t.created_at, s.name AS seller_name
      FROM tasks t
      LEFT JOIN sellers s ON s.id = t.seller_id
      WHERE t.deleted_at IS NULL${companyClause}
      ORDER BY t.created_at DESC LIMIT $1`;
    const { rows } = await db.query(sqlText, p);
    return rows;
  },

  async selfServiceSummary(companyId) {
    const { clause, params } = this._company(companyId);
    let sclause = clause.replace("company_id", "t.company_id");
    const autoParams = [...params, ...params];
    const ordersRes = await db.query(
      `SELECT COUNT(id) AS total FROM tasks t WHERE t.source = 'autoatendimento' AND t.deleted_at IS NULL${sclause}`,
      params.length ? params : [],
    );
    let pays = [];
    if (params.length) {
      const payRes = await db.query(
        `SELECT status, COUNT(id) AS total FROM payment_receipts WHERE company_id = $1 GROUP BY status`,
        [companyId],
      );
      pays = payRes.rows;
    } else {
      const payRes = await db.query(
        `SELECT status, COUNT(id) AS total FROM payment_receipts GROUP BY status`,
      );
      pays = payRes.rows;
    }
    return {
      totalOrders: parseInt(ordersRes.rows[0]?.total || 0, 10),
      receipts: pays.map((r) => ({ status: r.status, total: parseInt(r.total, 10) })),
    };
  },
};

module.exports = DashboardRepository;
