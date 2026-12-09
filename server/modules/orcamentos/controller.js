const OrcamentosService = require("./service");

class OrcamentosController {
  async list(req, res) {
    try {
      return res.json(await OrcamentosService.list(req.user, req.query || {}));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao listar orçamentos." });
    }
  }

  async show(req, res) {
    try {
      return res.json(await OrcamentosService.get(req.user, req.params.id));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao buscar orçamento." });
    }
  }

  async create(req, res) {
    try {
      return res
        .status(201)
        .json(await OrcamentosService.create(req.user, req.body));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao criar orçamento." });
    }
  }

  async update(req, res) {
    try {
      return res.json(
        await OrcamentosService.update(req.user, req.params.id, req.body),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao atualizar orçamento." });
    }
  }

  async remove(req, res) {
    try {
      return res.json(await OrcamentosService.remove(req.user, req.params.id));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao remover orçamento." });
    }
  }

  async converter(req, res) {
    try {
      return res
        .status(201)
        .json(await OrcamentosService.converter(req.user, req.params.id));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao converter orçamento em pedido." });
    }
  }
}

module.exports = new OrcamentosController();
