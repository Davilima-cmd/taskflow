const { Router } = require("express");
const controller = require("./controller");
const {
  requireAuth,
  requireCompany,
  requirePermission,
} = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);
router.use(requireCompany);

router.get("/", requirePermission("faturamento.visualizar"), (req, res) =>
  controller.list(req, res),
);
router.get(
  "/summary",
  requirePermission("faturamento.visualizar"),
  (req, res) => controller.summary(req, res),
);
router.get("/:id", requirePermission("faturamento.visualizar"), (req, res) =>
  controller.show(req, res),
);
router.post("/", requirePermission("faturamento.criar"), (req, res) =>
  controller.create(req, res),
);
router.put("/:id", requirePermission("faturamento.editar"), (req, res) =>
  controller.update(req, res),
);
router.delete("/:id", requirePermission("faturamento.remover"), (req, res) =>
  controller.remove(req, res),
);

module.exports = router;
