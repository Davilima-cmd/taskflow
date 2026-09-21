const VendedoresService = require("./service");

class VendedoresController {
  async index(req, res) {
    try {
      return res.json(await VendedoresService.list(req.user, req.query || {}));
    } catch (error) {
      console.error("? [VendedoresController.index]:", error);
      return res.status(500).json({ error: "Erro ao listar vendedores." });
    }
  }

  async sales(req, res) {
    try {
      return res.json(await VendedoresService.sales(req.user));
    } catch (error) {
      console.error("? [VendedoresController.sales]:", error);
      return res.status(500).json({ error: "Erro ao calcular vendas por vendedor." });
    }
  }

  async show(req, res) {
    try {
      return res.json(await VendedoresService.get(req.user, req.params.id));
    } catch (error) {
      console.error("? [VendedoresController.show]:", error);
      return res.status(error.statusCode || 404).json({ error: error.message || "Vendedor n?o encontrado." });
    }
  }

  async store(req, res) {
    try {
      return res.status(201).json(await VendedoresService.create(req.user, req.body));
    } catch (error) {
      console.error("? [VendedoresController.store]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao criar vendedor." });
    }
  }

  async update(req, res) {
    try {
      return res.json(await VendedoresService.update(req.user, req.params.id, req.body));
    } catch (error) {
      console.error("? [VendedoresController.update]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao atualizar vendedor." });
    }
  }

  async destroy(req, res) {
    try {
      return res.json(await VendedoresService.remove(req.user, req.params.id));
    } catch (error) {
      console.error("? [VendedoresController.destroy]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao eliminar vendedor." });
    }
  }
}
module.exports = new VendedoresController();
