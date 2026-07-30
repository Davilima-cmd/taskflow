const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/requireAuth');

const router = express.Router();
router.use(requireAuth);

// Listar todos os documentos
router.get('/', async (req, res) => {
  try {
    const result = await db.query('SELECT id, title, updated_at FROM docs ORDER BY updated_at DESC');
    return res.json(result.rows || []);
  } catch (err) {
    console.error('❌ Erro ao buscar documentos:', err);
    return res.status(500).json({ error: 'Erro ao buscar documentos.' });
  }
});

// Buscar um documento específico por ID
router.get('/:id', async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM docs WHERE id = $1', [req.params.id]);
    const doc = result.rows[0];
    
    if (!doc) return res.status(404).json({ error: 'Documento não encontrado.' });
    return res.json(doc);
  } catch (err) {
    console.error('❌ Erro ao buscar documento por ID:', err);
    return res.status(500).json({ error: 'Erro ao buscar documento.' });
  }
});

// Criar um novo documento
router.post('/', async (req, res) => {
  const { title } = req.body;
  const docTitle = title || 'Sem título';
  
  try {
    const insertQuery = `
      INSERT INTO docs (title, content, updated_by) 
      VALUES ($1, $2, $3) 
      RETURNING id
    `;
    const result = await db.query(insertQuery, [docTitle, '', req.session.user.id]);
    return res.json({ id: result.rows[0].id });
  } catch (err) {
    console.error('❌ Erro ao criar documento:', err);
    return res.status(500).json({ error: 'Erro ao criar documento.' });
  }
});

// Atualizar um documento existente
router.put('/:id', async (req, res) => {
  const { title, content } = req.body;

  try {
    const checkResult = await db.query('SELECT * FROM docs WHERE id = $1', [req.params.id]);
    const doc = checkResult.rows[0];
    
    if (!doc) return res.status(404).json({ error: 'Documento não encontrado.' });

    // datetime('now') foi substituído por CURRENT_TIMESTAMP do PostgreSQL
    const updateQuery = `
      UPDATE docs 
      SET title = $1, content = $2, updated_by = $3, updated_at = CURRENT_TIMESTAMP 
      WHERE id = $4
    `;
    await db.query(updateQuery, [
      title ?? doc.title, 
      content ?? doc.content, 
      req.session.user.id, 
      req.params.id
    ]);

    return res.json({ ok: true });
  } catch (err) {
    console.error('❌ Erro ao atualizar documento:', err);
    return res.status(500).json({ error: 'Erro ao atualizar documento.' });
  }
});

// Excluir um documento
router.delete('/:id', async (req, res) => {
  try {
    await db.query('DELETE FROM docs WHERE id = $1', [req.params.id]);
    return res.json({ ok: true });
  } catch (err) {
    console.error('❌ Erro ao excluir documento:', err);
    return res.status(500).json({ error: 'Erro ao excluir documento.' });
  }
});

module.exports = router;
