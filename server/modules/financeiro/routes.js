const { Router } = require("express");
const controller = require("./controller");
const validator = require("./validator");
const { requireAuth, requireCompany } = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);
router.use(requireCompany);

// ?? Listar e ? Registrar lan?a?amentos financeiros
router.get("/", (req, res) => controller.index(req, res));
router.get("/summary", (req, res) => controller.summary(req, res));
router.post("/", validator.validateCreate, (req, res) =>
  controller.store(req, res),
);
router.post("/:id/mark-paid", (req, res) => controller.markPaid(req, res));
router.post("/:id/cancel", (req, res) => controller.cancel(req, res));

// ?? Detalhes, ?? edi??o e estados
router.get("/:id", (req, res) => controller.show(req, res));
router.put("/:id", (req, res) => controller.update(req, res));
router.patch("/:id/pay", (req, res) => controller.markPaid(req, res));
router.patch("/:id/cancel", (req, res) => controller.cancel(req, res));
router.delete("/:id", (req, res) => controller.destroy(req, res));

module.exports = router;
