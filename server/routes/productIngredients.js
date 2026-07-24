const express = require('express');
const router = express.Router();
const db = require('../db');

// 1. Buscar a receita / ficha técnica de um produto específico
router.get('/:productId', async (req, res) => {
  const { productId } = req.params;
  try {
    const query = `
      SELECT pi.id, pi.quantity, i.id as ingredient_id, i.name, i.unit, i.cost_price
      FROM product_ingredients pi
      JOIN ingredients i ON pi.ingredient_id = i.id
      WHERE pi.product_id = $1
    `;
    const result = await db.query(query, [productId]);
    return res.json(result.rows);
  } catch (err) {
    console.error('Erro ao buscar ficha técnica:', err);
    return res.status(500).json({ error: 'Erro ao buscar ficha técnica.' });
  }
});

// 2. Adicionar/Vincular um insumo ao produto (ex: 200g de Morango no Bolo X)
router.post('/', async (req, res) => {
  const { product_id, ingredient_id, quantity } = req.body;

  if (!product_id || !ingredient_id || !quantity) {
    return res.status(400).json({ error: 'Produto, Insumo e Quantidade são obrigatórios.' });
  }

  try {
    const query = `
      INSERT INTO product_ingredients (product_id, ingredient_id, quantity)
      VALUES ($1, $2, $3)
      RETURNING *
    `;
    const result = await db.query(query, [product_id, ingredient_id, quantity]);
    return res.json(result.rows[0]);
  } catch (err) {
    console.error('Erro ao vincular insumo ao produto:', err);
    return res.status(500).json({ error: 'Erro ao salvar ingrediente no produto.' });
  }
});

// 3. Remover um insumo da ficha técnica do produto
router.delete('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await db.query('DELETE FROM product_ingredients WHERE id = $1', [id]);
    return res.json({ ok: true });
  } catch (err) {
    console.error('Erro ao remover item da ficha técnica:', err);
    return res.status(500).json({ error: 'Erro ao remover item.' });
  }
});

module.exports = router;
