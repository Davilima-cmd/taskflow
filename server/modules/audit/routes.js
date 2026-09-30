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

const canReadAudit = requirePermission("auditoria.visualizar");

// Rotas fixas antes das dinâmicas (:id)
router.get("/summary", canReadAudit, (req, res) => controller.summary(req, res));
router.get("/entity/:entity/:entityId", canReadAudit, (req, res) =>
  controller.timeline(req, res),
);
router.get("/", canReadAudit, (req, res) => controller.index(req, res));
router.get("/:id", canReadAudit, (req, res) => controller.show(req, res));

module.exports = router;
