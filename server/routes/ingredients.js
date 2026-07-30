const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth } = require('../middleware/requireAuth'); // 🛡️ Importação correta

router.use(requireAuth); // 🛡️ Protege as rotas de insumos

// 1. Listar todos os insumos
router.get('/', async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM ingredients ORDER BY name ASC');
    return res.json(result.rows);
  } catch (err) {
    console.error('Erro ao buscar insumos:', err);
    return res.status(500).json({ error: 'Erro ao buscar insumos.' });
  }
});

// 2. Cadastrar novo insumo
router.post('/', async (req, res) => {
  const { name, unit, stock_quantity, min_stock, cost_price, unit_cost } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'O nome do insumo é obrigatório.' });
  }

  try {
    const query = `
      INSERT INTO ingredients (name, unit, stock_quantity, min_stock, cost_price)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `;
    const values = [
      name.trim(), 
      unit || 'g', 
      parseFloat(stock_quantity) || 0, 
      parseFloat(min_stock) || 0, 
      parseFloat(cost_price ?? unit_cost) || 0.0 // Aceita ambos os nomes do front
    ];

    const result = await db.query(query, values);
    return res.json(result.rows[0]);
  } catch (err) {
    console.error('Erro ao criar insumo:', err);
    return res.status(500).json({ error: 'Erro ao salvar insumo.' });
  }
});

// 3. Atualizar estoque/dados do insumo
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, unit, stock_quantity, min_stock, cost_price, unit_cost } = req.body;

  try {
    const query = `
      UPDATE ingredients 
      SET name = $1, unit = $2, stock_quantity = $3, min_stock = $4, cost_price = $5
      WHERE id = $6
      RETURNING *
    `;
    const result = await db.query(query, [
      name, 
      unit, 
      parseFloat(stock_quantity) || 0, 
      parseFloat(min_stock) || 0, 
      parseFloat(cost_price ?? unit_cost) || 0, 
      id
    ]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Insumo não encontrado.' });
    }

    return res.json(result.rows[0]);
  } catch (err) {
    console.error('Erro ao atualizar insumo:', err);
    return res.status(500).json({ error: 'Erro ao atualizar insumo.' });
  }
});

// 4. Excluir insumo
router.delete('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await db.query('DELETE FROM ingredients WHERE id = $1', [id]);
    return res.json({ ok: true });
  } catch (err) {
    console.error('Erro ao deletar insumo:', err);
    return res.status(500).json({ error: 'Erro ao deletar insumo.' });
  }
});

module.exports = router;
