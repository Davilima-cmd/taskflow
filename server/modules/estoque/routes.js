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

module.exports = router;

