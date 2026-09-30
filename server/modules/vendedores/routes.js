const { Router } = require("express");
const controller = require("./controller");
const validator = require("./validator");
const { requireAuth, requireCompany } = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);
router.use(requireCompany);

router.get("/", (req, res) => controller.index(req, res));
router.get("/sales", (req, res) => controller.sales(req, res));
router.get("/:id", (req, res) => controller.show(req, res));
router.post("/", validator.validateCreate, (req, res) => controller.store(req, res));
router.put("/:id", (req, res) => controller.update(req, res));
router.delete("/:id", (req, res) => controller.destroy(req, res));

module.exports = router;
