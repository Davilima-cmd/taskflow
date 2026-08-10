const { Router } = require('express');
const companiesController = require('./companiesController');
const companiesValidator = require('./companiesValidator');
const { requireAuth, requireRole } = require('../../middleware/requireAuth');

const router = Router();

// Aplica o middleware de autenticação JWT em todas as rotas de empresas
router.use(requireAuth);

// 📋 Listar empresas e 🔍 Exibir detalhes
router.get('/', (req, res) => companiesController.index(req, res));
router.get('/:id', (req, res) => companiesController.show(req, res));

// ➕ Cadastrar nova empresa (Restrito para ADMIN ou cargos autorizados)
router.post(
  '/', 
  requireRole(['ADMIN']), 
  companiesValidator.validateCreate, 
  (req, res) => companiesController.store(req, res)
);

// ✏️ Atualizar dados da empresa (Restrito para ADMIN e GERENTE)
router.put(
  '/:id', 
  requireRole(['ADMIN', 'GERENTE']), 
  companiesValidator.validateUpdate, 
  (req, res) => companiesController.update(req, res)
);

// 🗑️ Excluir / Desativar empresa (Restrito exclusivamente para ADMIN)
router.delete(
  '/:id', 
  requireRole(['ADMIN']), 
  (req, res) => companiesController.destroy(req, res)
);

module.exports = router;
