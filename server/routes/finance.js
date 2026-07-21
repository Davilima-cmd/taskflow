const express = require('express');
const router = express.Router();
const db = require('../db');

// Rota para obter o resumo financeiro dos pedidos
router.get('/summary', async (req, res) => {
  try {
    // Busca métricas gerais agregando os dados da tabela de tarefas/pedidos
    const metrics = await db.query(`
      SELECT 
        COALESCE(SUM(total), 0) AS faturamento_total,
        COALESCE(SUM(CASE WHEN paid = true THEN total ELSE 0 END), 0) AS total_pago,
        COALESCE(SUM(CASE WHEN paid = false OR paid IS NULL THEN total ELSE 0 END), 0) AS total_pendente,
        COUNT(id) AS total_pedidos
      FROM tasks;
    `);

    // Busca detalhamento por forma de pagamento
    const paymentMethods = await db.query(`
      SELECT 
        COALESCE(payment_method, 'Não informado') AS metodo,
        COUNT(id) AS qtd,
        COALESCE(SUM(total), 0) AS total
      FROM tasks
      GROUP BY payment_method
      ORDER BY total DESC;
    `);

    res.json({
      summary: metrics.rows[0],
      paymentMethods: paymentMethods.rows
    });
  } catch (err) {
    console.error('Erro ao buscar dados financeiros:', err);
    res.status(500).json({ error: 'Erro ao calcular dados financeiros.' });
  }
});

module.exports = router;
