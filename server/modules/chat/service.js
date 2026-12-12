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

const ChatRepository = require("./repository");

const ChatService = {
  async history(channel, limit, companyId = null) {
    return ChatRepository.history(channel, limit, companyId);
  },
  async removeMessage(userId, id, companyId = null) {
    const ok = await ChatRepository.deleteMessage(id, userId, companyId);
    if (!ok) {
      throw Object.assign(new Error("Mensaje n?o encontrado ou sem permis?o."), { statusCode: 404 });
    }
    return { ok: true };
  },
};

module.exports = ChatService;
