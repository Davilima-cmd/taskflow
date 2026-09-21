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
