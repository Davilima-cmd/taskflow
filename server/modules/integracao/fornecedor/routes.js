const express = require('express');
const FornecedorController = require('./controller');
const {
  requireAuth,
  requireCompany,
} = require('../../../middleware/requireAuth');

const router = express.Router();

// All routes require authentication + company context (multi-tenant)
router.use(requireAuth);
router.use(requireCompany);

/**
 * POST /api/integracao/fornecedor
 * Create a new fornecedor
 */
router.post('/', async (req, res) => {
  await FornecedorController.create(req, res);
});

/**
 * GET /api/integracao/fornecedor
 * List fornecedores (paginated, with search)
 */
router.get('/', async (req, res) => {
  await FornecedorController.list(req, res);
});

/**
 * GET /api/integracao/fornecedor/:id
 * Get fornecedor by ID
 */
router.get('/:id', async (req, res) => {
  await FornecedorController.getById(req, res);
});

/**
 * PATCH /api/integracao/fornecedor/:id
 * Update fornecedor
 */
router.patch('/:id', async (req, res) => {
  await FornecedorController.update(req, res);
});

/**
 * DELETE /api/integracao/fornecedor/:id
 * Soft delete fornecedor
 */
router.delete('/:id', async (req, res) => {
  await FornecedorController.delete(req, res);
});

module.exports = router;
