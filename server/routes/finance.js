const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth } = require('../middleware/requireAuth');

// Exige autenticação para todas as rotas financeiras
router.use(requireAuth);

// Helper para obter o Tenant (company_id)
const getCompanyId = (req) => req.user?.company_id || null;

// Rota para obter o resumo financeiro dos pedidos
router.get('/summary', async (req, res) => {
  const companyId = getCompanyId(req);

  try {
    const params = [];
    let companyWhere = '';

    if (companyId) {
      params.push(companyId);
      companyWhere = ' AND company_id = $1';
    }

    // 1. Busca métricas gerais agregando os dados da tabela tasks
    const metricsQuery = `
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
      FROM tasks
      WHERE deleted_at IS NULL ${companyWhere};
    `;
    const metrics = await db.query(metricsQuery, params);

    // 2. Busca detalhamento por forma de pagamento
    const paymentMethodsQuery = `
      SELECT 
        COALESCE(NULLIF(forma_pagamento, ''), 'Não informado') AS metodo,
        COUNT(id) AS qtd,
        COALESCE(SUM(CAST(valor_total AS NUMERIC)), 0) AS total
      FROM tasks
      WHERE deleted_at IS NULL ${companyWhere}
      GROUP BY forma_pagamento
      ORDER BY total DESC;
    `;
    const paymentMethods = await db.query(paymentMethodsQuery, params);

    // 3. Complemento da tabela 'financial_records' para lançamentos avulsos
    let extraRecords = [];
    try {
      const extraQuery = `
        SELECT type, description, amount, status, payment_method, created_at
        FROM financial_records
        WHERE deleted_at IS NULL ${companyWhere}
        ORDER BY created_at DESC
        LIMIT 50
      `;
      const extraRes = await db.query(extraQuery, params);
      extraRecords = extraRes.rows || [];
    } catch (recordErr) {
      console.warn('⚠️ Tabela financial_records não consultada ou sem dados.');
    }

    return res.json({
      summary: metrics.rows[0] || { faturamento_total: 0, total_pago: 0, total_pendente: 0, total_pedidos: 0 },
      paymentMethods: paymentMethods.rows || [],
      records: extraRecords
    });
  } catch (err) {
    console.error('❌ Erro ao buscar dados financeiros:', err);
    return res.status(500).json({ error: 'Erro ao calcular dados financeiros.' });
  }
});

// Rota complementar para listar extrato/lançamentos
router.get('/records', async (req, res) => {
  const companyId = getCompanyId(req);

  try {
    let queryText = `
      SELECT id, cliente AS descricao, valor_total AS valor, status_pagamento AS status, forma_pagamento AS metodo, created_at
      FROM tasks
      WHERE deleted_at IS NULL
    `;
    const params = [];

    if (companyId) {
      params.push(companyId);
      queryText += ' AND company_id = $1';
    }

    queryText += `
      ORDER BY created_at DESC
      LIMIT 100
    `;

    const result = await db.query(queryText, params);
    return res.json(result.rows || []);
  } catch (err) {
    console.error('❌ Erro ao buscar extrato financeiro:', err);
    return res.status(500).json({ error: 'Erro ao buscar extrato financeiro.' });
  }
});

module.exports = router;
