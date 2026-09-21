const { Router } = require("express");
const controller = require("./controller");
const {
  requireAuth,
  requirePermission,
} = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);

router.get(
  "/produtos",
  requirePermission("estoque.produto.visualizar"),
  (req, res) => controller.listProdutos(req, res),
);
router.post(
  "/produtos",
  requirePermission("estoque.produto.criar"),
  (req, res) => controller.createProduto(req, res),
);
router.put(
  "/produtos/:id",
  requirePermission("estoque.produto.editar"),
  (req, res) => controller.updateProduto(req, res),
);
router.delete(
  "/produtos/:id",
  requirePermission("estoque.produto.remover"),
  (req, res) => controller.deleteProduto(req, res),
);

router.get(
  "/armazens",
  requirePermission("estoque.armazem.visualizar"),
  (req, res) => controller.listArmazens(req, res),
);
router.post(
  "/armazens",
  requirePermission("estoque.armazem.criar"),
  (req, res) => controller.createArmazem(req, res),
);

router.get(
  "/saldos",
  requirePermission("estoque.saldo.visualizar"),
  (req, res) => controller.listSaldos(req, res),
);
router.post(
  "/movimentos",
  requirePermission("estoque.movimento.criar"),
  (req, res) => controller.registrarMovimento(req, res),
);

module.exports = router;
