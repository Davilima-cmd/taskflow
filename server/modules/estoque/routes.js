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

const canViewProduct = requirePermission("estoque.produto.visualizar");
const canCreateProduct = requirePermission("estoque.produto.criar");
const canEditProduct = requirePermission("estoque.produto.editar");
const canRemoveProduct = requirePermission("estoque.produto.remover");
const canViewWarehouse = requirePermission("estoque.armazem.visualizar");
const canCreateWarehouse = requirePermission("estoque.armazem.criar");
const canViewBalance = requirePermission("estoque.saldo.visualizar");
const canMove = requirePermission("estoque.movimento.criar");
const canViewBalanco = requirePermission("estoque.balanco.visualizar");
const canCreateBalanco = requirePermission("estoque.balanco.criar");
const canApplyBalanco = requirePermission("estoque.balanco.aplicar");
const canReprocess = requirePermission("estoque.reprocessar");

// Rotas fixas antes das dinâmicas (:id)
router.get("/produtos", canViewProduct, (req, res) => controller.listProdutos(req, res));
router.get("/abaixo-minimo", canViewProduct, (req, res) =>
  controller.listAbaixoMinimo(req, res),
);
router.get("/sugestao-compra", canViewProduct, (req, res) =>
  controller.sugestaoCompra(req, res),
);
router.post("/produtos", canCreateProduct, (req, res) =>
  controller.createProduto(req, res),
);
router.put("/produtos/:id", canEditProduct, (req, res) =>
  controller.updateProduto(req, res),
);
router.delete("/produtos/:id", canRemoveProduct, (req, res) =>
  controller.deleteProduto(req, res),
);

router.get("/armazens", canViewWarehouse, (req, res) =>
  controller.listArmazens(req, res),
);
router.post("/armazens", canCreateWarehouse, (req, res) =>
  controller.createArmazem(req, res),
);

router.get("/saldos", canViewBalance, (req, res) => controller.listSaldos(req, res));
router.get("/movimentos", canViewBalance, (req, res) =>
  controller.listMovimentos(req, res),
);
router.post("/movimentos", canMove, (req, res) =>
  controller.registrarMovimento(req, res),
);

// Reprocessamento: recalcula os saldos a partir dos movimentos.
router.post("/reprocessar", canReprocess, (req, res) =>
  controller.reprocessarEstoque(req, res),
);

// Balanço (contagem → conferência → aplicação). Rotas fixas antes de :id.
router.get("/balancos", canViewBalanco, (req, res) =>
  controller.listBalancos(req, res),
);
router.post("/balancos", canCreateBalanco, (req, res) =>
  controller.createBalanco(req, res),
);
router.get("/balancos/:id", canViewBalanco, (req, res) =>
  controller.getBalanco(req, res),
);
router.post("/balancos/:id/conferir", canCreateBalanco, (req, res) =>
  controller.conferirBalanco(req, res),
);
router.post("/balancos/:id/aplicar", canApplyBalanco, (req, res) =>
  controller.aplicarBalanco(req, res),
);
router.post("/balancos/:id/cancelar", canCreateBalanco, (req, res) =>
  controller.cancelarBalanco(req, res),
);
router.put("/balancos/:id/itens/:itemId", canCreateBalanco, (req, res) =>
  controller.atualizarItemBalanco(req, res),
);

module.exports = router;

