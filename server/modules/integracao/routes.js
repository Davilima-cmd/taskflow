const { Router } = require("express");
const controller = require("./controller");
const FornecedorController = require("./fornecedor/controller");
const {
  requireAuth,
  requireCompany,
  requirePermission,
  requireRole,
} = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);
router.use(requireCompany);

const adminOrManager = requireRole(["ADMIN", "GERENTE"]);

// Fornecedor routes (Passo 6: antes só autenticação + empresa; agora
// exigem permissão, como as de cliente — ver server/utils/permissoes.js)
router.post(
  "/fornecedor",
  requirePermission("integracao.fornecedor.criar"),
  (req, res) => FornecedorController.create(req, res),
);
router.get(
  "/fornecedor",
  requirePermission("integracao.fornecedor.visualizar"),
  (req, res) => FornecedorController.list(req, res),
);
router.get(
  "/fornecedor/:id",
  requirePermission("integracao.fornecedor.visualizar"),
  (req, res) => FornecedorController.getById(req, res),
);
router.patch(
  "/fornecedor/:id",
  requirePermission("integracao.fornecedor.editar"),
  (req, res) => FornecedorController.update(req, res),
);
router.delete(
  "/fornecedor/:id",
  requirePermission("integracao.fornecedor.remover"),
  (req, res) => FornecedorController.delete(req, res),
);

// Cliente routes (legacy)
router.get(
  "/clientes",
  requirePermission("integracao.cliente.visualizar"),
  (req, res) => controller.listClientes(req, res),
);
router.get(
  "/clientes/:id",
  requirePermission("integracao.cliente.visualizar"),
  (req, res) => controller.showCliente(req, res),
);
router.post(
  "/clientes",
  requirePermission("integracao.cliente.criar"),
  (req, res) => controller.createCliente(req, res),
);
router.put(
  "/clientes/:id",
  requirePermission("integracao.cliente.criar"),
  (req, res) => controller.updateCliente(req, res),
);
router.delete("/clientes/:id", adminOrManager, (req, res) =>
  controller.deleteCliente(req, res),
);

router.get(
  "/grupos-cliente",
  requirePermission("integracao.grupo.visualizar"),
  (req, res) => controller.listGruposCliente(req, res),
);
router.post(
  "/grupos-cliente",
  requirePermission("integracao.grupo.criar"),
  (req, res) => controller.createGrupoCliente(req, res),
);

module.exports = router;
