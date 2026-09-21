const FaturamentoService = require("./service");

class FaturamentoController {
  async list(req, res) {
    try {
      return res.json(await FaturamentoService.list(req.user, req.query || {}));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao listar faturamentos." });
    }
  }

  async show(req, res) {
    try {
      return res.json(await FaturamentoService.get(req.user, req.params.id));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao buscar faturamento." });
    }
  }

  async create(req, res) {
    try {
      return res
        .status(201)
        .json(await FaturamentoService.create(req.user, req.body));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao criar faturamento." });
    }
  }

  async update(req, res) {
    try {
      return res.json(
        await FaturamentoService.update(req.user, req.params.id, req.body),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao atualizar faturamento." });
    }
  }

  async remove(req, res) {
    try {
      return res.json(await FaturamentoService.remove(req.user, req.params.id));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao remover faturamento." });
    }
  }

  async summary(req, res) {
    try {
      return res.json(await FaturamentoService.summary(req.user));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao calcular resumo." });
    }
  }
}

module.exports = new FaturamentoController();
