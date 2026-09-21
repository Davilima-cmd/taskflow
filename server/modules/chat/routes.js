const { Router } = require("express");
const controller = require("./controller");
const { requireAuth } = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);

router.get("/:channel/history", (req, res) => controller.history(req, res));
router.delete("/messages/:id", (req, res) => controller.destroy(req, res));

module.exports = router;
