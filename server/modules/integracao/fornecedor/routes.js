const express = require('express');
const FornecedorController = require('./controller');
const {
  requireAuth,
  requireCompany,
  requirePermission,
} = require('../../../middleware/requireAuth');

// Passo 6: fornecedor exige permissão, como as rotas de cliente em
// integracao/routes.js. COMPRADOR e FINANCEIRO têm visualizar/criar/editar
// no pacote do cargo; remover é só ADMIN (via "*").
const canView = requirePermission('integracao.fornecedor.visualizar');
const canCreate = requirePermission('integracao.fornecedor.criar');
const canEdit = requirePermission('integracao.fornecedor.editar');
const canRemove = requirePermission('integracao.fornecedor.remover');

const router = express.Router();

// All routes require authentication + company context (multi-tenant)
router.use(requireAuth);
router.use(requireCompany);

/**
 * POST /api/integracao/fornecedor
 * Create a new fornecedor
 */
router.post('/', canCreate, async (req, res) => {
  await FornecedorController.create(req, res);
});

/**
 * GET /api/integracao/fornecedor
 * List fornecedores (paginated, with search)
 */
router.get('/', canView, async (req, res) => {
  await FornecedorController.list(req, res);
});

/**
 * GET /api/integracao/fornecedor/:id
 * Get fornecedor by ID
 */
router.get('/:id', canView, async (req, res) => {
  await FornecedorController.getById(req, res);
});

/**
 * PATCH /api/integracao/fornecedor/:id
 * Update fornecedor
 */
router.patch('/:id', canEdit, async (req, res) => {
  await FornecedorController.update(req, res);
});

/**
 * DELETE /api/integracao/fornecedor/:id
 * Soft delete fornecedor
 */
router.delete('/:id', canRemove, async (req, res) => {
  await FornecedorController.delete(req, res);
});

module.exports = router;
