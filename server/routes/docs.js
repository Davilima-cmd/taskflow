const express = require('express');
const db = require('../db');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();
router.use(requireAuth);

// Listar todos os documentos
router.get('/', (req, res) => {
  db.all('SELECT id, title, updated_at FROM docs ORDER BY updated_at DESC', [], (err, rows) => {
    if (err) return res.status(500).json({ error: 'Erro ao buscar documentos.' });
    res.json(rows || []);
  });
});

// Buscar um documento específico por ID
router.get('/:id', (req, res) => {
  db.get('SELECT * FROM docs WHERE id = ?', [req.params.id], (err, doc) => {
    if (err) return res.status(500).json({ error: 'Erro ao buscar documento.' });
    if (!doc) return res.status(404).json({ error: 'Documento não encontrado.' });
    res.json(doc);
  });
});

// Criar um novo documento
router.post('/', (req, res) => {
  const { title } = req.body;
  const docTitle = title || 'Sem título';
  
  db.run(
    'INSERT INTO docs (title, content, updated_by) VALUES (?, ?, ?)',
    [docTitle, '', req.session.user.id],
    function (err) {
      if (err) return res.status(500).json({ error: 'Erro ao criar documento.' });
      res.json({ id: this.lastID });
    }
  );
});

// Atualizar um documento existente
router.put('/:id', (req, res) => {
  const { title, content } = req.body;

  db.get('SELECT * FROM docs WHERE id = ?', [req.params.id], (err, doc) => {
    if (err || !doc) return res.status(404).json({ error: 'Documento não encontrado.' });

    db.run(
      `UPDATE docs SET title = ?, content = ?, updated_by = ?, updated_at = datetime('now') WHERE id = ?`,
      [title ?? doc.title, content ?? doc.content, req.session.user.id, req.params.id],
      function (err) {
        if (err) return res.status(500).json({ error: 'Erro ao atualizar documento.' });
        res.json({ ok: true });
      }
    );
  });
});

// Excluir um documento
router.delete('/:id', (req, res) => {
  db.run('DELETE FROM docs WHERE id = ?', [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: 'Erro ao excluir documento.' });
    res.json({ ok: true });
  });
});

module.exports = router;