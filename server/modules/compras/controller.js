const ComprasService = require("./service");

class ComprasController {
  async index(req, res) {
    try {
      return res.json(await ComprasService.list(req.user, req.query || {}));
    } catch (error) {
      console.error("[ComprasController.index]:", error);
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao listar compras." });
    }
  }

  async show(req, res) {
    try {
      return res.json(await ComprasService.get(req.user, req.params.id));
    } catch (error) {
      console.error("[ComprasController.show]:", error);
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao buscar compra." });
    }
  }

  async store(req, res) {
    try {
      return res
        .status(201)
        .json(await ComprasService.create(req.user, req.body));
    } catch (error) {
      console.error("[ComprasController.store]:", error);
      return res
        .status(error.statusCode || 400)
        .json({ error: error.message || "Erro ao criar compra." });
    }
  }

  async update(req, res) {
    try {
      return res.json(
        await ComprasService.update(req.user, req.params.id, req.body),
      );
    } catch (error) {
      console.error("[ComprasController.update]:", error);
      return res
        .status(error.statusCode || 400)
        .json({ error: error.message || "Erro ao atualizar compra." });
    }
  }

  async remove(req, res) {
    try {
      return res.json(await ComprasService.remove(req.user, req.params.id));
    } catch (error) {
      console.error("[ComprasController.remove]:", error);
      return res
        .status(error.statusCode || 400)
        .json({ error: error.message || "Erro ao remover compra." });
    }
  }

  async destroy(req, res) {
    return this.remove(req, res);
  }

  async summary(req, res) {
    try {
      return res.json(await ComprasService.summary(req.user));
    } catch (error) {
      console.error("[ComprasController.summary]:", error);
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro na síntese de compras." });
    }
  }
}

module.exports = new ComprasController();
