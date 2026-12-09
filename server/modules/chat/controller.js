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

const ChatService = require("./service");

class ChatController {
  async history(req, res) {
    try {
      return res.json(
        await ChatService.history(
          req.params.channel,
          req.query.limit,
          req.user?.company_id || null,
        ),
      );
    } catch (error) {
      console.error("? [ChatController.history]:", error);
      return res.status(500).json({ error: "Erro ao carregar o hist?rico." });
    }
  }

  async destroy(req, res) {
    try {
      return res.json(
        await ChatService.removeMessage(
          req.user.id,
          req.params.id,
          req.user.company_id || null,
        ),
      );
    } catch (error) {
      console.error("? [ChatController.destroy]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao eliminar a mensagem." });
    }
  }
}
module.exports = new ChatController();
