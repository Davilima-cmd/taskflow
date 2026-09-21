const { Router } = require("express");
const controller = require("./controller");
const {
  requireAuth,
  requirePermission,
  requireRole,
} = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);

const adminOrManager = requireRole(["ADMIN", "GERENTE"]);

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
