const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/requireAuth');

const router = express.Router();
router.use(requireAuth);

// Helper para obter o ID do usuário
const getUserId = (req) => {
  return req.user?.id || req.session?.user?.id || null;
};

// Helper para obter o ID da empresa (Tenant)
const getCompanyId = (req) => {
  return req.user?.company_id || null;
};

// 1. Listar todos os documentos ativos da empresa
router.get('/', async (req, res) => {
  const companyId = getCompanyId(req);

  try {
    let queryText = 'SELECT id, title, updated_at FROM docs WHERE deleted_at IS NULL';
    const params = [];

    if (companyId) {
      params.push(companyId);
      queryText += ' AND company_id = $1';
    }

    queryText += ' ORDER BY updated_at DESC';

    const result = await db.query(queryText, params);
    return res.json(result.rows || []);
  } catch (err) {
    console.error('❌ Erro ao buscar documentos:', err);
    return res.status(500).json({ error: 'Erro ao buscar documentos.' });
  }
});

// 2. Buscar um documento específico por ID
router.get('/:id', async (req, res) => {
  const companyId = getCompanyId(req);

  try {
    let queryText = 'SELECT * FROM docs WHERE id = $1 AND deleted_at IS NULL';
    const params = [req.params.id];

    if (companyId) {
      params.push(companyId);
      queryText += ' AND company_id = $2';
    }

    const result = await db.query(queryText, params);
    const doc = result.rows[0];
    
    if (!doc) return res.status(404).json({ error: 'Documento não encontrado.' });
    return res.json(doc);
  } catch (err) {
    console.error('❌ Erro ao buscar documento por ID:', err);
    return res.status(500).json({ error: 'Erro ao buscar documento.' });
  }
});

// 3. Criar um novo documento
router.post('/', async (req, res) => {
  const { title } = req.body;
  const docTitle = title || 'Sem título';
  const userId = getUserId(req);
  const companyId = getCompanyId(req);

  try {
    let result;
    try {
      const insertQuery = `
        INSERT INTO docs (title, content, updated_by, company_id) 
        VALUES ($1, $2, $3, $4) 
        RETURNING id
      `;
      result = await db.query(insertQuery, [docTitle, '', userId, companyId]);
    } catch (dbErr) {
      // Fallback caso a coluna 'updated_by' ou 'company_id' não exista na estrutura legada
      console.warn('⚠️ Fallback ao criar documento:', dbErr.message);
      const simpleInsert = `
        INSERT INTO docs (title, content) 
        VALUES ($1, $2) 
        RETURNING id
      `;
      result = await db.query(simpleInsert, [docTitle, '']);
    }

    return res.json({ id: result.rows[0].id });
  } catch (err) {
    console.error('❌ Erro ao criar documento:', err);
    return res.status(500).json({ error: 'Erro ao criar documento.' });
  }
});

// 4. Atualizar um documento existente
router.put('/:id', async (req, res) => {
  const { title, content } = req.body;
  const userId = getUserId(req);
  const companyId = getCompanyId(req);

  try {
    let checkQuery = 'SELECT * FROM docs WHERE id = $1 AND deleted_at IS NULL';
    const params = [req.params.id];

    if (companyId) {
      params.push(companyId);
      checkQuery += ' AND company_id = $2';
    }

    const checkResult = await db.query(checkQuery, params);
    const doc = checkResult.rows[0];
    
    if (!doc) return res.status(404).json({ error: 'Documento não encontrado.' });

    try {
      const updateQuery = `
        UPDATE docs 
        SET title = $1, content = $2, updated_by = $3, updated_at = CURRENT_TIMESTAMP 
        WHERE id = $4 ${companyId ? 'AND company_id = $5' : ''}
      `;
      const updateParams = [
        title ?? doc.title, 
        content ?? doc.content, 
        userId, 
        req.params.id
      ];

      if (companyId) updateParams.push(companyId);

      await db.query(updateQuery, updateParams);
    } catch (upErr) {
      // Fallback para tabela sem colunas estendidas
      const simpleUpdate = `
        UPDATE docs 
        SET title = $1, content = $2, updated_at = CURRENT_TIMESTAMP 
        WHERE id = $3
      `;
      await db.query(simpleUpdate, [
        title ?? doc.title, 
        content ?? doc.content, 
        req.params.id
      ]);
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error('❌ Erro ao atualizar documento:', err);
    return res.status(500).json({ error: 'Erro ao atualizar documento.' });
  }
});

// 5. Excluir um documento (Soft Delete)
router.delete('/:id', async (req, res) => {
  const companyId = getCompanyId(req);

  try {
    let deleteQuery = 'UPDATE docs SET deleted_at = CURRENT_TIMESTAMP WHERE id = $1';
    const params = [req.params.id];

    if (companyId) {
      deleteQuery += ' AND company_id = $2';
      params.push(companyId);
    }

    deleteQuery += ' RETURNING id';

    const result = await db.query(deleteQuery, params);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Documento não encontrado.' });
    }

    return res.json({ ok: true, message: 'Documento removido com sucesso.' });
  } catch (err) {
    console.error('❌ Erro ao excluir documento:', err);
    return res.status(500).json({ error: 'Erro ao excluir documento.' });
  }
});

module.exports = router;
