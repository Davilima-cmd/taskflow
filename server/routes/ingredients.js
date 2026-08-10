const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth } = require('../middleware/requireAuth');

// Protege todas as rotas de insumos com o middleware de autenticação
router.use(requireAuth);

// Helper para obter o Tenant (company_id)
const getCompanyId = (req) => req.user?.company_id || null;

// 1. Listar todos os insumos da empresa
router.get('/', async (req, res) => {
  const companyId = getCompanyId(req);

  try {
    let queryText = 'SELECT * FROM ingredients WHERE deleted_at IS NULL';
    const params = [];

    if (companyId) {
      params.push(companyId);
      queryText += ' AND company_id = $1';
    }

    queryText += ' ORDER BY name ASC';

    const result = await db.query(queryText, params);
    return res.json(result.rows || []);
  } catch (err) {
    console.error('❌ Erro ao buscar insumos:', err);
    return res.status(500).json({ error: 'Erro ao buscar insumos.' });
  }
});

// 2. Cadastrar novo insumo
router.post('/', async (req, res) => {
  const { name, unit, stock_quantity, min_stock, cost_price, unit_cost } = req.body;
  const companyId = getCompanyId(req);

  if (!name) {
    return res.status(400).json({ error: 'O nome do insumo é obrigatório.' });
  }

  try {
    const query = `
      INSERT INTO ingredients (name, unit, stock_quantity, min_stock, cost_price, company_id)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `;
    const values = [
      name.trim(), 
      unit || 'g', 
      parseFloat(stock_quantity) || 0, 
      parseFloat(min_stock) || 0, 
      parseFloat(cost_price ?? unit_cost) || 0.0,
      companyId
    ];

    const result = await db.query(query, values);
    return res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('❌ Erro ao criar insumo:', err);
    return res.status(500).json({ error: 'Erro ao salvar insumo.' });
  }
});

// 3. Atualizar estoque/dados do insumo
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, unit, stock_quantity, min_stock, cost_price, unit_cost } = req.body;
  const companyId = getCompanyId(req);

  try {
    let checkQuery = 'SELECT * FROM ingredients WHERE id = $1 AND deleted_at IS NULL';
    const checkParams = [id];

    if (companyId) {
      checkQuery += ' AND company_id = $2';
      checkParams.push(companyId);
    }

    const checkRes = await db.query(checkQuery, checkParams);
    if (checkRes.rows.length === 0) {
      return res.status(404).json({ error: 'Insumo não encontrado.' });
    }

    const currentItem = checkRes.rows[0];

    const query = `
      UPDATE ingredients 
      SET name = $1, 
          unit = $2, 
          stock_quantity = $3, 
          min_stock = $4, 
          cost_price = $5,
          updated_at = NOW()
      WHERE id = $6 ${companyId ? 'AND company_id = $7' : ''}
      RETURNING *
    `;

    const values = [
      name !== undefined ? name : currentItem.name, 
      unit !== undefined ? unit : currentItem.unit, 
      stock_quantity !== undefined ? parseFloat(stock_quantity) : currentItem.stock_quantity, 
      min_stock !== undefined ? parseFloat(min_stock) : currentItem.min_stock, 
      (cost_price !== undefined || unit_cost !== undefined) ? parseFloat(cost_price ?? unit_cost) : currentItem.cost_price, 
      id
    ];

    if (companyId) values.push(companyId);

    const result = await db.query(query, values);
    return res.json(result.rows[0]);
  } catch (err) {
    console.error('❌ Erro ao atualizar insumo:', err);
    return res.status(500).json({ error: 'Erro ao atualizar insumo.' });
  }
});

// 4. Excluir insumo (Soft Delete)
router.delete('/:id', async (req, res) => {
  const { id } = req.params;
  const companyId = getCompanyId(req);

  try {
    let deleteQuery = 'UPDATE ingredients SET deleted_at = CURRENT_TIMESTAMP WHERE id = $1';
    const params = [id];

    if (companyId) {
      deleteQuery += ' AND company_id = $2';
      params.push(companyId);
    }

    deleteQuery += ' RETURNING id';

    const result = await db.query(deleteQuery, params);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Insumo não encontrado.' });
    }

    return res.json({ ok: true, message: 'Insumo removido com sucesso.' });
  } catch (err) {
    console.error('❌ Erro ao deletar insumo:', err);
    return res.status(500).json({ error: 'Erro ao deletar insumo.' });
  }
});

module.exports = router;
