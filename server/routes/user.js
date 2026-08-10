const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireAuth } = require('../middleware/requireAuth');

// Protege todas as rotas de usuários
router.use(requireAuth);

// Helper para obter o Tenant (company_id)
const getCompanyId = (req) => req.user?.company_id || null;

// Middleware de verificação de papel de Administrador
const requireAdminRole = (req, res, next) => {
  const userRole = req.user?.role || (req.user?.is_admin ? 'ADMIN' : 'VENDEDOR');
  if (userRole !== 'ADMIN') {
    return res.status(403).json({ error: 'Acesso negado. Apenas administradores podem gerenciar usuários.' });
  }
  next();
};

// 1. Listar todos os usuários da empresa
router.get('/', async (req, res) => {
  const companyId = getCompanyId(req);

  try {
    let queryText = `
      SELECT 
        id, 
        name, 
        email, 
        color, 
        COALESCE(is_admin, FALSE) as is_admin, 
        COALESCE(role, CASE WHEN is_admin = TRUE THEN 'ADMIN' ELSE 'VENDEDOR' END) as role, 
        COALESCE(is_suspended, FALSE) as is_suspended, 
        limit_date, 
        company_id,
        created_at, 
        updated_at 
      FROM users 
      WHERE deleted_at IS NULL
    `;
    const params = [];

    if (companyId) {
      params.push(companyId);
      queryText += ' AND company_id = $1';
    }

    queryText += ' ORDER BY id ASC';

    const result = await db.query(queryText, params);
    return res.json(result.rows || []);
  } catch (err) {
    console.error('❌ Erro ao buscar usuários:', err);
    return res.status(500).json({ error: 'Erro no servidor ao buscar usuários.' });
  }
});

// 2. Criar novo usuário via Painel (Requer permissão de ADMIN)
router.post('/', requireAdminRole, async (req, res) => {
  const { name, email, password, role, limitDate, limit_date } = req.body;
  const companyId = getCompanyId(req);
  const finalLimitDate = limitDate || limit_date || '2999-12-31';

  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Nome, email e senha são obrigatórios.' });
  }

  try {
    const userCheck = await db.query('SELECT * FROM users WHERE email = $1 AND deleted_at IS NULL', [email]);
    if (userCheck.rows.length > 0) {
      return res.status(400).json({ error: 'Este e-mail já está cadastrado.' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Define perfil e booleano de admin
    const userRole = role || 'VENDEDOR';
    const isAdmin = userRole === 'ADMIN';

    const result = await db.query(
      `INSERT INTO users (name, email, password_hash, role, is_admin, limit_date, company_id) 
       VALUES ($1, $2, $3, $4, $5, $6, $7) 
       RETURNING id, name, email, role, is_admin, is_suspended, limit_date, company_id, created_at`,
      [name.toUpperCase().trim(), email.trim(), passwordHash, userRole, isAdmin, finalLimitDate, companyId]
    );

    return res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('❌ Erro ao criar usuário:', err);
    return res.status(500).json({ error: 'Erro ao criar usuário no banco.' });
  }
});

// 3. Editar usuário e/ou redefinir senha (Requer permissão de ADMIN)
router.put('/:id', requireAdminRole, async (req, res) => {
  const { id } = req.params;
  const { name, email, role, password, limitDate, limit_date } = req.body;
  const companyId = getCompanyId(req);
  const finalLimitDate = limitDate || limit_date || '2999-12-31';

  try {
    const userRole = role || 'VENDEDOR';
    const isAdmin = userRole === 'ADMIN';

    // Garante que o usuário a ser editado pertença à mesma empresa
    let checkQuery = 'SELECT * FROM users WHERE id = $1 AND deleted_at IS NULL';
    const checkParams = [id];

    if (companyId) {
      checkQuery += ' AND company_id = $2';
      checkParams.push(companyId);
    }

    const checkRes = await db.query(checkQuery, checkParams);
    if (checkRes.rows.length === 0) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    // Se uma nova senha for informada, atualiza com o novo hash
    if (password && password.trim() !== '') {
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(password, salt);

      const updateQuery = `
        UPDATE users 
        SET name = $1, email = $2, role = $3, is_admin = $4, password_hash = $5, limit_date = $6, updated_at = CURRENT_TIMESTAMP 
        WHERE id = $7 ${companyId ? 'AND company_id = $8' : ''}
        RETURNING id, name, email, role, is_admin, is_suspended, limit_date, updated_at
      `;
      const updateParams = [
        name.toUpperCase().trim(), 
        email.trim(), 
        userRole, 
        isAdmin, 
        passwordHash, 
        finalLimitDate, 
        id
      ];

      if (companyId) updateParams.push(companyId);

      const result = await db.query(updateQuery, updateParams);
      return res.json(result.rows[0]);
    } else {
      // Atualiza sem alterar a senha
      const updateQuery = `
        UPDATE users 
        SET name = $1, email = $2, role = $3, is_admin = $4, limit_date = $5, updated_at = CURRENT_TIMESTAMP 
        WHERE id = $6 ${companyId ? 'AND company_id = $7' : ''}
        RETURNING id, name, email, role, is_admin, is_suspended, limit_date, updated_at
      `;
      const updateParams = [
        name.toUpperCase().trim(), 
        email.trim(), 
        userRole, 
        isAdmin, 
        finalLimitDate, 
        id
      ];

      if (companyId) updateParams.push(companyId);

      const result = await db.query(updateQuery, updateParams);
      return res.json(result.rows[0]);
    }
  } catch (err) {
    console.error('❌ Erro ao atualizar usuário:', err);
    return res.status(500).json({ error: 'Erro ao atualizar usuário no banco.' });
  }
});

// 4. Alternar status Desativado/Ativo (is_suspended) (Requer permissão de ADMIN)
router.patch('/:id/toggle-status', requireAdminRole, async (req, res) => {
  const { id } = req.params;
  const companyId = getCompanyId(req);

  try {
    let updateQuery = `
      UPDATE users 
      SET is_suspended = NOT is_suspended, updated_at = CURRENT_TIMESTAMP 
      WHERE id = $1 AND deleted_at IS NULL
    `;
    const params = [id];

    if (companyId) {
      updateQuery += ' AND company_id = $2';
      params.push(companyId);
    }

    updateQuery += ' RETURNING id, is_suspended, updated_at';

    const result = await db.query(updateQuery, params);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    return res.json(result.rows[0]);
  } catch (err) {
    console.error('❌ Erro ao alterar status:', err);
    return res.status(500).json({ error: 'Erro ao atualizar usuário.' });
  }
});

// 5. Excluir usuário do sistema (Soft Delete) (Requer permissão de ADMIN)
router.delete('/:id', requireAdminRole, async (req, res) => {
  const { id } = req.params;
  const companyId = getCompanyId(req);

  try {
    let deleteQuery = 'UPDATE users SET deleted_at = CURRENT_TIMESTAMP WHERE id = $1 AND deleted_at IS NULL';
    const params = [id];

    if (companyId) {
      deleteQuery += ' AND company_id = $2';
      params.push(companyId);
    }

    deleteQuery += ' RETURNING id';

    const result = await db.query(deleteQuery, params);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }

    return res.json({ message: 'Usuário excluído com sucesso.', id });
  } catch (err) {
    console.error('❌ Erro ao excluir usuário:', err);
    return res.status(500).json({ error: 'Erro ao excluir usuário do banco.' });
  }
});

module.exports = router;
