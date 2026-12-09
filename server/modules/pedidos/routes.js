const { Router } = require("express");
const controller = require("./controller");
const validator = require("./validator");
const {
  requireAuth,
  requireCompany,
  requirePermission,
} = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);
router.use(requireCompany);

// Passo 6: pedidos passam a exigir permissão (antes, qualquer usuário
// autenticado da empresa podia criar, editar, excluir e mover pedidos).
// VENDEDOR tem visualizar/criar/editar/mover no pacote do cargo; remover
// é só ADMIN (excluir reverte reservas e cancela o recebível).
const canView = requirePermission("pedidos.visualizar");
const canCreate = requirePermission("pedidos.criar");
const canEdit = requirePermission("pedidos.editar");
const canMove = requirePermission("pedidos.mover");
const canRemove = requirePermission("pedidos.remover");

// ??? Quadro Kanban de pedidos
router.get("/board", canView, (req, res) => controller.board(req, res));

// ?? CRUD de Pedidos
router.get("/", canView, (req, res) => controller.index(req, res));
router.post("/", canCreate, validator.validateCreate, (req, res) =>
  controller.store(req, res),
);

// ? Subtareas / CheckLists
router.post("/:id/subtasks", canEdit, (req, res) =>
  controller.addSubtask(req, res),
);
router.put("/subtasks/:subtaskId/toggle", canEdit, (req, res) =>
  controller.toggleSubtask(req, res),
);
router.delete("/subtasks/:subtaskId", canEdit, (req, res) =>
  controller.deleteSubtask(req, res),
);

// Compatibility aliases used by the current task screen.
router.get("/tasks/:id", canView, (req, res) => controller.show(req, res));
router.get("/tasks/:id/activities", canView, (req, res) =>
  controller.activities(req, res),
);
router.post("/tasks/:id/subtasks", canEdit, (req, res) =>
  controller.addSubtask(req, res),
);
router.put("/subtasks/:subtaskId/toggle", canEdit, (req, res) =>
  controller.toggleSubtask(req, res),
);
router.delete("/subtasks/:subtaskId", canEdit, (req, res) =>
  controller.deleteSubtask(req, res),
);
router.post("/tasks", canCreate, validator.validateCreate, (req, res) =>
  controller.store(req, res),
);
router.put("/tasks/:id", canEdit, (req, res) => controller.update(req, res));
router.delete("/tasks/:id", canRemove, (req, res) =>
  controller.destroy(req, res),
);

router.get("/:id", canView, (req, res) => controller.show(req, res));
router.put("/:id", canEdit, (req, res) => controller.update(req, res));
router.delete("/:id", canRemove, (req, res) => controller.destroy(req, res));
router.put("/:id/move", canMove, validator.validateMove, (req, res) =>
  controller.move(req, res),
);
router.get("/:id/activities", canView, (req, res) =>
  controller.activities(req, res),
);

module.exports = router;
