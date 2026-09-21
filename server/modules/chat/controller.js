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
