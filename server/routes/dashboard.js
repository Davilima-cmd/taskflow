const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/requireAuth');

const router = express.Router();

/**
 * GET /api/dashboard/kpis
 * Retorna os indicadores chaves de desempenho (KPIs) com suporte Multi-tenant
 */
router.get('/kpis', requireAuth, async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const currentMonth = new Date().toISOString().slice(0, 7);
    const companyId = req.user?.company_id || null;

    // Helper para montar filtro de company_id
    const addCompanyFilter = (baseQuery, params, paramIndex) => {
      if (companyId) {
        params.push(companyId);
        return `${baseQuery} AND company_id = $${paramIndex}`;
      }
      return baseQuery;
    };

    // 1. Faturamento e Vendas do Dia (usando tasks / pedidos)
    let todayParams = [today];
    let todayQuery = `
      SELECT COALESCE(SUM(valor_total), 0) as total, COUNT(id) as count
      FROM tasks
      WHERE DATE(created_at) = $1 AND deleted_at IS NULL
    `;
    todayQuery = addCompanyFilter(todayQuery, todayParams, 2);
    const todaySalesRes = await db.query(todayQuery, todayParams);

    // 2. Faturamento do Mês
    let monthParams = [currentMonth];
    let monthQuery = `
      SELECT COALESCE(SUM(valor_total), 0) as total
      FROM tasks
      WHERE TO_CHAR(created_at, 'YYYY-MM') = $1 AND deleted_at IS NULL
    `;
    monthQuery = addCompanyFilter(monthQuery, monthParams, 2);
    const monthSalesRes = await db.query(monthQuery, monthParams);

    // 3. Insumos/Ingredientes com Estoque Crítico
    let stockParams = [];
    let lowStockQuery = `
      SELECT COUNT(id) as count
      FROM ingredients
      WHERE stock_quantity <= min_stock
    `;
    lowStockQuery = addCompanyFilter(lowStockQuery, stockParams, 1);
    const lowStockRes = await db.query(lowStockQuery, stockParams);

    // 4. Financeiro: Contas a Receber e Contas a Pagar do Mês
    let financeParams = [currentMonth];
    let financeQuery = `
      SELECT 
        COALESCE(SUM(CASE WHEN type = 'RECEITA' AND status = 'PENDENTE' THEN amount ELSE 0 END), 0) as to_receive,
        COALESCE(SUM(CASE WHEN type = 'DESPESA' AND status = 'PENDENTE' THEN amount ELSE 0 END), 0) as to_pay
      FROM financial_records
      WHERE TO_CHAR(due_date, 'YYYY-MM') = $1 AND deleted_at IS NULL
    `;
    financeQuery = addCompanyFilter(financeQuery, financeParams, 2);
    const financeRes = await db.query(financeQuery, financeParams);

    return res.json({
      todaySales: parseFloat(todaySalesRes.rows[0].total),
      todayCount: parseInt(todaySalesRes.rows[0].count, 10),
      monthSales: parseFloat(monthSalesRes.rows[0].total),
      lowStockCount: parseInt(lowStockRes.rows[0].count, 10),
      toReceive: parseFloat(financeRes.rows[0].to_receive),
      toPay: parseFloat(financeRes.rows[0].to_pay)
    });

  } catch (err) {
    console.error('❌ Erro ao carregar KPIs do Dashboard:', err);
    return res.status(500).json({ error: 'Erro interno ao buscar métricas do dashboard.' });
  }
});

/**
 * GET /api/dashboard/recent-sales
 * Retorna os últimos pedidos / vendas efetuados
 */
router.get('/recent-sales', requireAuth, async (req, res) => {
  try {
    const companyId = req.user?.company_id || null;
    const params = [];

    let query = `
      SELECT t.id, t.title, t.cliente, t.valor_total, t.forma_pagamento, t.status_pagamento, t.created_at,
             u.name as seller_name
      FROM tasks t
      LEFT JOIN users u ON u.id = t.assignee_id
      WHERE t.deleted_at IS NULL
    `;

    if (companyId) {
      params.push(companyId);
      query += ` AND t.company_id = $${params.length}`;
    }

    query += `
      ORDER BY t.created_at DESC
      LIMIT 6
    `;

    const result = await db.query(query, params);
    return res.json(result.rows);
  } catch (err) {
    console.error('❌ Erro ao buscar vendas recentes:', err);
    return res.status(500).json({ error: 'Erro ao buscar vendas recentes.' });
  }
});

module.exports = router;
