const DocumentosSaidaService = require("./service");

class DocumentosSaidaController {
  async list(req, res) {
    try {
      return res.json(
        await DocumentosSaidaService.list(req.user, req.query || {}),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao listar documentos de saída." });
    }
  }

  async show(req, res) {
    try {
      return res.json(await DocumentosSaidaService.get(req.user, req.params.id));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao buscar documento de saída." });
    }
  }

  async create(req, res) {
    try {
      return res
        .status(201)
        .json(await DocumentosSaidaService.create(req.user, req.body));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao criar documento de saída." });
    }
  }
}

module.exports = new DocumentosSaidaController();
