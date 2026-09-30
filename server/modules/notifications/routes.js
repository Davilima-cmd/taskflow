const { Router } = require("express");
const controller = require("./controller");
const {
  requireAuth,
  requireCompany,
} = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);
router.use(requireCompany);

// Rotas fixas antes das dinâmicas (:key)
router.get("/", (req, res) => controller.index(req, res));
router.get("/summary", (req, res) => controller.summary(req, res));
router.post("/read-all", (req, res) => controller.markAllRead(req, res));
router.post("/:key/read", (req, res) => controller.markRead(req, res));
router.delete("/:key/read", (req, res) => controller.markUnread(req, res));

module.exports = router;
