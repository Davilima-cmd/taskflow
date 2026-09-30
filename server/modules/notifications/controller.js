const NotificationsService = require("./service");

class NotificationsController {
  async index(req, res) {
    try {
      return res.json(await NotificationsService.list(req.user, req.query || {}));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao carregar as notificações." });
    }
  }

  async summary(req, res) {
    try {
      return res.json(await NotificationsService.summary(req.user, req.query || {}));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao resumir as notificações." });
    }
  }

  async markRead(req, res) {
    try {
      return res.json(
        await NotificationsService.markRead(req.user, decodeURIComponent(req.params.key)),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao marcar a notificação como lida." });
    }
  }

  async markUnread(req, res) {
    try {
      return res.json(
        await NotificationsService.markUnread(req.user, decodeURIComponent(req.params.key)),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao reabrir a notificação." });
    }
  }

  async markAllRead(req, res) {
    try {
      return res.json(await NotificationsService.markAllRead(req.user, req.query || {}));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao marcar as notificações como lidas." });
    }
  }
}

module.exports = new NotificationsController();
