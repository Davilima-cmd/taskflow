// ============================================================================
// OPERACAO DE LOJA - PDV de balcao (Passo 9 do plano de realinhamento).
//
// Modulo ISOLADO: venda presencial de balcao. Nao faz parte da ideia
// original do sistema (controle de producao + entrega + autoatendimento) e
// nenhum outro modulo importa este modulo - so server/index.js o monta em
// /api/pdv. O PDV depende de pedidos (cria o pedido da venda) e de
// financeiro (baixa do recebimento), mas o nucleo nao depende dele.
//
// Decisao PENDENTE para o Davi: manter isolado como operacao de loja ou
// remover. Ver docs/operacao-de-loja.md. Nao remover nada sem essa decisao.
// ============================================================================

const { Router } = require("express");
const controller = require("./controller");
const { requireAuth, requireCompany } = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);
router.use(requireCompany);

router.get("/products", (req, res) => controller.products(req, res));
router.get("/customers", (req, res) => controller.customers(req, res));
router.post("/customers", (req, res) => controller.createCustomer(req, res));
router.get("/sellers", (req, res) => controller.sellers(req, res));
router.get("/summary", (req, res) => controller.summary(req, res));
router.post("/orders", (req, res) => controller.checkout(req, res));
router.post("/orders/:id/pay", (req, res) => controller.pay(req, res));

module.exports = router;
