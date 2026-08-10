const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth } = require('../middleware/requireAuth');

// Protege todas as rotas da ficha técnica
router.use(requireAuth);

// Helper para obter o Tenant (company_id)
const getCompanyId = (req) => req.user?.company_id || null;

// 1. Buscar a receita / ficha técnica de um produto específico
router.get('/:productId', async (req, res) => {
  const { productId } = req.params;
  const companyId = getCompanyId(req);

  try {
    let query = `
      SELECT pi.id, pi.quantity, i.id as ingredient_id, i.name, i.unit, i.cost_price
      FROM product_ingredients pi
      JOIN ingredients i ON pi.ingredient_id = i.id
      JOIN products p ON pi.product_id = p.id
      WHERE pi.product_id = $1 AND p.deleted_at IS NULL AND i.deleted_at IS NULL
    `;
    const params = [productId];

    if (companyId) {
      params.push(companyId);
      query += ` AND pi.company_id = $2`;
    }

    const result = await db.query(query, params);
    return res.json(result.rows || []);
  } catch (err) {
    console.error('❌ Erro ao buscar ficha técnica:', err);
    return res.status(500).json({ error: 'Erro ao buscar ficha técnica.' });
  }
});

// 2. Adicionar/Vincular um insumo ao produto (ex: 200g de Morango no Bolo X)
router.post('/', async (req, res) => {
  const { product_id, ingredient_id, quantity } = req.body;
  const companyId = getCompanyId(req);

  if (!product_id || !ingredient_id || !quantity) {
    return res.status(400).json({ error: 'Produto, Insumo e Quantidade são obrigatórios.' });
  }

  try {
    const query = `
      INSERT INTO product_ingredients (product_id, ingredient_id, quantity, company_id)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `;
    const values = [product_id, ingredient_id, parseFloat(quantity) || 0, companyId];

    const result = await db.query(query, values);
    return res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('❌ Erro ao vincular insumo ao produto:', err);
    return res.status(500).json({ error: 'Erro ao salvar ingrediente no produto.' });
  }
});

// 3. Remover um insumo da ficha técnica do produto
router.delete('/:id', async (req, res) => {
  const { id } = req.params;
  const companyId = getCompanyId(req);

  try {
    let query = 'DELETE FROM product_ingredients WHERE id = $1';
    const params = [id];

    if (companyId) {
      params.push(companyId);
      query += ' AND company_id = $2';
    }

    query += ' RETURNING id';

    const result = await db.query(query, params);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Item não encontrado na ficha técnica.' });
    }

    return res.json({ ok: true, message: 'Ingrediente removido com sucesso.' });
  } catch (err) {
    console.error('❌ Erro ao remover item da ficha técnica:', err);
    return res.status(500).json({ error: 'Erro ao remover item.' });
  }
});

module.exports = router;
