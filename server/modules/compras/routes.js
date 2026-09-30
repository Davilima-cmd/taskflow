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

module.exports = router;
