const { Router } = require("express");
const controller = require("./controller");
const { validateCreate } = require("./validator");
const {
  requireAuth,
  requireCompany,
  requirePermission,
} = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);
router.use(requireCompany);

// Orçamento é Faturamento (módulo 3): reutiliza as permissões de
// faturamento — sem criar strings novas de permissão neste lote
// (ADMIN e FINANCEIRO já as têm; ver server/routes/auth.js).
router.get("/", requirePermission("faturamento.visualizar"), (req, res) =>
  controller.list(req, res),
);
router.get("/:id", requirePermission("faturamento.visualizar"), (req, res) =>
  controller.show(req, res),
);
router.post(
  "/",
  requirePermission("faturamento.criar"),
  validateCreate,
  (req, res) => controller.create(req, res),
);
router.put("/:id", requirePermission("faturamento.editar"), (req, res) =>
  controller.update(req, res),
);
router.delete("/:id", requirePermission("faturamento.remover"), (req, res) =>
  controller.remove(req, res),
);
router.post(
  "/:id/converter",
  requirePermission("faturamento.criar"),
  (req, res) => controller.converter(req, res),
);

module.exports = router;
