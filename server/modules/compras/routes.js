const express = require("express");
const {
  requireAuth,
  requireCompany,
  requirePermission,
} = require("../../middleware/requireAuth");
const controller = require("./controller");

const router = express.Router();

router.use(requireAuth);
router.use(requireCompany);

router.get(
  "/summary",
  requirePermission("compras.visualizar"),
  controller.summary.bind(controller),
);
router.get(
  "/",
  requirePermission("compras.visualizar"),
  controller.index.bind(controller),
);
router.get(
  "/:id",
  requirePermission("compras.visualizar"),
  controller.show.bind(controller),
);
router.post(
  "/",
  requirePermission("compras.criar"),
  controller.store.bind(controller),
);
router.put(
  "/:id",
  requirePermission("compras.editar"),
  controller.update.bind(controller),
);
router.delete(
  "/:id",
  requirePermission("compras.remover"),
  controller.destroy.bind(controller),
);

// Aprovação / rejeição de compras (state machine)
router.post(
  "/:id/aprovar",
  requirePermission("compras.aprovar"),
  controller.approve.bind(controller),
);
router.post(
  "/:id/rejeitar",
  requirePermission("compras.rejeitar"),
  controller.reject.bind(controller),
);
router.post(
  "/:id/receber",
  requirePermission("compras.receber"),
  controller.receive.bind(controller),
);

// Transições de estado da state machine
router.get(
  "/:id/transicoes",
  requirePermission("compras.visualizar"),
  controller.transicoes.bind(controller),
);

module.exports = router;
