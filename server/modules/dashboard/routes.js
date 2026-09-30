const { Router } = require("express");
const controller = require("./controller");
const { requireAuth, requireCompany } = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);
router.use(requireCompany);

router.get("/kpis", (req, res) => controller.kpis(req, res));
router.get("/recent-sales", (req, res) => controller.recent(req, res));

module.exports = router;
