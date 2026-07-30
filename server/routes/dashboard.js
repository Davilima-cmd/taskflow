const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/requireAuth');

const router = express.Router();

/**
 * GET /api/dashboard/kpis
 * Retorna os indicadores chaves de desempenho (KPIs)
 */
router.get('/kpis', requireAuth, async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const currentMonth = new Date().toISOString().slice(0, 7);

    // 1. Faturamento do Dia
    const todaySalesQuery = `
      SELECT COALESCE(SUM(total_amount), 0) as total, COUNT(id) as count
      FROM sales
      WHERE DATE(created_at) = $1 AND status != 'CANCELED'
    `;
    const todaySalesRes = await db.query(todaySalesQuery, [today]);

    // 2. Faturamento do Mês
    const monthSalesQuery = `
      SELECT COALESCE(SUM(total_amount), 0) as total
      FROM sales
      WHERE TO_CHAR(created_at, 'YYYY-MM') = $1 AND status != 'CANCELED'
    `;
    const monthSalesRes = await db.query(monthSalesQuery, [currentMonth]);

    // 3. Produtos em Estoque Crítico
    const lowStockQuery = `
      SELECT COUNT(id) as count
      FROM products
      WHERE current_stock <= min_stock AND is_active = true
    `;
    const lowStockRes = await db.query(lowStockQuery);

    // 4. Financeiro: Contas a Receber / Contas a Pagar do Mês
    const financeQuery = `
      SELECT 
        COALESCE(SUM(CASE WHEN type = 'INCOME' AND status = 'PENDING' THEN amount ELSE 0 END), 0) as to_receive,
        COALESCE(SUM(CASE WHEN type = 'EXPENSE' AND status = 'PENDING' THEN amount ELSE 0 END), 0) as to_pay
      FROM financial_transactions
      WHERE TO_CHAR(due_date, 'YYYY-MM') = $1
    `;
    const financeRes = await db.query(financeQuery, [currentMonth]);

    return res.json({
      todaySales: parseFloat(todaySalesRes.rows[0].total),
      todayCount: parseInt(todaySalesRes.rows[0].count, 10),
      monthSales: parseFloat(monthSalesRes.rows[0].total),
      lowStockCount: parseInt(lowStockRes.rows[0].count, 10),
      toReceive: parseFloat(financeRes.rows[0].to_receive),
      toPay: parseFloat(financeRes.rows[0].to_pay)
    });

  } catch (err) {
    console.error('Erro ao carregar KPIs do Dashboard:', err);
    return res.status(500).json({ error: 'Erro interno ao buscar métricas.' });
  }
});

/**
 * GET /api/dashboard/recent-sales
 * Retorna as últimas vendas efetuadas
 */
router.get('/recent-sales', requireAuth, async (req, res) => {
  try {
    const query = `
      SELECT s.id, s.total_amount, s.payment_method, s.status, s.created_at,
             u.name as seller_name, c.name as customer_name
      FROM sales s
      LEFT JOIN users u ON u.id = s.user_id
      LEFT JOIN customers c ON c.id = s.customer_id
      ORDER BY s.created_at DESC
      LIMIT 6
    `;
    const result = await db.query(query);
    return res.json(result.rows);
  } catch (err) {
    console.error('Erro ao buscar vendas recentes:', err);
    return res.status(500).json({ error: 'Erro ao buscar vendas recentes.' });
  }
});

module.exports = router;
