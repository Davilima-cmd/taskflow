const AuditService = require("./service");

class AuditController {
  async index(req, res) {
    try {
      return res.json(await AuditService.list(req.user, req.query || {}));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao listar a auditoria." });
    }
  }

  async show(req, res) {
    try {
      return res.json(
        await AuditService.getById(req.user, req.params.id, req.query || {}),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao buscar o registro de auditoria." });
    }
  }

  async timeline(req, res) {
    try {
      return res.json(
        await AuditService.timeline(
          req.user,
          req.params.entity,
          req.params.entityId,
          req.query || {},
        ),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao carregar o histórico do registro." });
    }
  }

  async summary(req, res) {
    try {
      return res.json(await AuditService.summary(req.user, req.query || {}));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao resumir a auditoria." });
    }
  }
}

module.exports = new AuditController();
