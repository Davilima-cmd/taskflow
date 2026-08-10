const express = require('express');
const router = express.Router();
const db = require('../db');

// Rota para obter o resumo financeiro dos pedidos
router.get('/summary', async (req, res) => {
  try {
    // 1. Busca métricas gerais agregando os dados da tabela tasks (utilizando os campos corretos em português)
    const metrics = await db.query(`
      SELECT 
        COALESCE(SUM(CAST(valor_total AS NUMERIC)), 0) AS faturamento_total,
        COALESCE(SUM(CASE 
          WHEN LOWER(status_pagamento) LIKE '%pago%' OR LOWER(status_pagamento) LIKE '%conclu%' THEN CAST(valor_total AS NUMERIC) 
          ELSE 0 
        END), 0) AS total_pago,
        COALESCE(SUM(CASE 
          WHEN LOWER(status_pagamento) NOT LIKE '%pago%' AND LOWER(status_pagamento) NOT LIKE '%conclu%' OR status_pagamento IS NULL THEN CAST(valor_total AS NUMERIC) 
          ELSE 0 
        END), 0) AS total_pendente,
        COUNT(id) AS total_pedidos
      FROM tasks;
    `);

    // 2. Busca detalhamento por forma de pagamento
    const paymentMethods = await db.query(`
      SELECT 
        COALESCE(NULLIF(forma_pagamento, ''), 'Não informado') AS metodo,
        COUNT(id) AS qtd,
        COALESCE(SUM(CAST(valor_total AS NUMERIC)), 0) AS total
      FROM tasks
      GROUP BY forma_pagamento
      ORDER BY total DESC;
    `);

    // 3. Fallback/Complemento da tabela 'financial_records' caso existam lançamentos avulsos
    let extraRecords = [];
    try {
      const extraRes = await db.query(`
        SELECT type, description, amount, status, payment_method, created_at
        FROM financial_records
        ORDER BY created_at DESC
        LIMIT 50
      `);
      extraRecords = extraRes.rows || [];
    } catch (recordErr) {
      console.warn('⚠️ Tabela financial_records não encontrada ou sem dados ainda.');
    }

    res.json({
      summary: metrics.rows[0] || { faturamento_total: 0, total_pago: 0, total_pendente: 0, total_pedidos: 0 },
      paymentMethods: paymentMethods.rows || [],
      records: extraRecords
    });
  } catch (err) {
    console.error('❌ Erro ao buscar dados financeiros:', err);
    res.status(500).json({ error: 'Erro ao calcular dados financeiros.' });
  }
});

// Rota complementar para listar extrato/lançamentos
router.get('/records', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT id, cliente AS descricao, valor_total AS valor, status_pagamento AS status, forma_pagamento AS metodo, created_at
      FROM tasks
      ORDER BY created_at DESC
      LIMIT 100
    `);
    res.json(result.rows || []);
  } catch (err) {
    console.error('❌ Erro ao buscar extrato financeiro:', err);
    res.status(500).json({ error: 'Erro ao buscar extrato financeiro.' });
  }
});

module.exports = router;
