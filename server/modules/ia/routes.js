const { Router } = require("express");
const controller = require("./controller");
const rateLimit = require("../../middleware/rateLimiter");
const {
  requireAuth,
  requireCompany,
} = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);
router.use(requireCompany);

// Consulta é leitura pesada (várias agregações): limite de uso por IP.
const iaLimiter = rateLimit(30, 60000);

router.get("/ajuda", (req, res) => controller.ajuda(req, res));
router.get("/consulta", iaLimiter, (req, res) => controller.consultarViaQuery(req, res));
router.post("/consulta", iaLimiter, (req, res) => controller.consultar(req, res));
// Piloto do passo 8 (alerta diário de compra): mesma rota /api/ia já
// montada no index.js — nenhuma montagem nova é necessária.
router.get("/alerta-compra", iaLimiter, (req, res) => controller.alertaCompra(req, res));

module.exports = router;
