const { Router } = require("express");
const controller = require("./controller");
const validator = require("./validator");
const { requireAuth, requireCompany, requireRole } = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);
router.use(requireCompany);

const adminOnly = requireRole(["ADMIN"]);

// ?? Pr?prio perfil
router.get("/me", (req, res) => controller.me(req, res));
router.put("/me", (req, res) => controller.updateProfile(req, res));
router.put("/me/password", validator.validatePassword, (req, res) => controller.changePassword(req, res));

// ?? Gest?o de usu?rios (Admin)
router.get("/", (req, res) => controller.index(req, res));
router.post("/", adminOnly, validator.validateCreate, (req, res) => controller.store(req, res));
router.put("/:id", adminOnly, (req, res) => controller.update(req, res));
router.patch("/:id/toggle-status", adminOnly, (req, res) => controller.toggleStatus(req, res));
router.delete("/:id", adminOnly, (req, res) => controller.destroy(req, res));

module.exports = router;
