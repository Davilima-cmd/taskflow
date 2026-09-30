const { Router } = require("express");
const controller = require("./controller");
const validator = require("./validator");
const { requireAuth, requireCompany } = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);
router.use(requireCompany);

// ??? Quadro Kanban de pedidos
router.get("/board", (req, res) => controller.board(req, res));

// ?? CRUD de Pedidos
router.get("/", (req, res) => controller.index(req, res));
router.post("/", validator.validateCreate, (req, res) => controller.store(req, res));

// ? Subtareas / CheckLists
router.post("/:id/subtasks", (req, res) => controller.addSubtask(req, res));
router.put("/subtasks/:subtaskId/toggle", (req, res) => controller.toggleSubtask(req, res));
router.delete("/subtasks/:subtaskId", (req, res) => controller.deleteSubtask(req, res));

// Compatibility aliases used by the current task screen.
router.get("/tasks/:id", (req, res) => controller.show(req, res));
router.get("/tasks/:id/activities", (req, res) => controller.activities(req, res));
router.post("/tasks/:id/subtasks", (req, res) => controller.addSubtask(req, res));
router.put("/subtasks/:subtaskId/toggle", (req, res) => controller.toggleSubtask(req, res));
router.delete("/subtasks/:subtaskId", (req, res) => controller.deleteSubtask(req, res));
router.post("/tasks", validator.validateCreate, (req, res) => controller.store(req, res));
router.put("/tasks/:id", (req, res) => controller.update(req, res));
router.delete("/tasks/:id", (req, res) => controller.destroy(req, res));

router.get("/:id", (req, res) => controller.show(req, res));
router.put("/:id", (req, res) => controller.update(req, res));
router.delete("/:id", (req, res) => controller.destroy(req, res));
router.put("/:id/move", validator.validateMove, (req, res) => controller.move(req, res));
router.get("/:id/activities", (req, res) => controller.activities(req, res));

module.exports = router;
