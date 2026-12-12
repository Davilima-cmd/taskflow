// ============================================================================
// OPERACAO DE LOJA - Chat interno (Passo 9 do plano de realinhamento).
//
// Modulo ISOLADO: comunicacao interna da equipe em tempo real. Nao faz
// parte da ideia original do sistema (controle de producao + entrega +
// autoatendimento) e nenhum outro modulo importa este modulo - so
// server/index.js o monta em /api/chat. O transporte em tempo real
// (socket "chat:message" / "chat:delete") vive em server/index.js, nao aqui.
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

router.get("/:channel/history", (req, res) => controller.history(req, res));
router.delete("/messages/:id", (req, res) => controller.destroy(req, res));

module.exports = router;
