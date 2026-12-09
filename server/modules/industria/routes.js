const { Router } = require("express");
const controller = require("./controller");
const {
  validateFicha,
  validateOrdem,
  validateApontamento,
} = require("./validator");
const {
  requireAuth,
  requireCompany,
  requirePermission,
} = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);
router.use(requireCompany);

// Indústria (módulo 5) tem permissões próprias (`industria.*`, ver
// server/routes/auth.js): ADMIN tem todas; ESTOQUISTA opera a produção
// (visualizar/criar/editar); COMPRADOR só visualiza (consome o
// planejamento). O painel de permissões por usuário (passo 6 do plano)
// vai refinar isso depois.
router.get(
  "/planejamento",
  requirePermission("industria.visualizar"),
  (req, res) => controller.planejamento(req, res),
);

router.get(
  "/fichas",
  requirePermission("industria.visualizar"),
  (req, res) => controller.listFichas(req, res),
);
router.get(
  "/fichas/:id",
  requirePermission("industria.visualizar"),
  (req, res) => controller.showFicha(req, res),
);
router.post(
  "/fichas",
  requirePermission("industria.criar"),
  validateFicha,
  (req, res) => controller.createFicha(req, res),
);
router.put(
  "/fichas/:id",
  requirePermission("industria.editar"),
  (req, res) => controller.updateFicha(req, res),
);
router.delete(
  "/fichas/:id",
  requirePermission("industria.remover"),
  (req, res) => controller.removeFicha(req, res),
);

router.get(
  "/ordens",
  requirePermission("industria.visualizar"),
  (req, res) => controller.listOrdens(req, res),
);
router.get(
  "/ordens/:id",
  requirePermission("industria.visualizar"),
  (req, res) => controller.showOrdem(req, res),
);
router.post(
  "/ordens",
  requirePermission("industria.criar"),
  validateOrdem,
  (req, res) => controller.createOrdem(req, res),
);
router.post(
  "/ordens/:id/iniciar",
  requirePermission("industria.editar"),
  (req, res) => controller.iniciarOrdem(req, res),
);
router.post(
  "/ordens/:id/cancelar",
  requirePermission("industria.editar"),
  (req, res) => controller.cancelarOrdem(req, res),
);
router.get(
  "/ordens/:id/insumos",
  requirePermission("industria.visualizar"),
  (req, res) => controller.calcularInsumos(req, res),
);
router.get(
  "/ordens/:id/apontamentos",
  requirePermission("industria.visualizar"),
  (req, res) => controller.listApontamentos(req, res),
);
router.post(
  "/ordens/:id/apontamentos",
  requirePermission("industria.criar"),
  validateApontamento,
  (req, res) => controller.apontarProducao(req, res),
);

module.exports = router;
