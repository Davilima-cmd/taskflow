const CatalogoService = require("./service");

class CatalogoController {
  async index(req, res) {
    try {
      return res.json(await CatalogoService.list(req.user, req.query || {}));
    } catch (error) {
      console.error("? [CatalogoController.index]:", error);
      return res.status(500).json({ error: "Erro ao listar productos." });
    }
  }

  async show(req, res) {
    try {
      return res.json(await CatalogoService.get(req.user, req.params.id));
    } catch (error) {
      console.error("? [CatalogoController.show]:", error);
      return res.status(error.statusCode || 404).json({ error: error.message || "Producto n?o encontrado." });
    }
  }

  async store(req, res) {
    try {
      const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
      return res.status(201).json(await CatalogoService.create(req.user, req.body, imageUrl));
    } catch (error) {
      console.error("? [CatalogoController.store]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao criar producto." });
    }
  }

  async update(req, res) {
    try {
      const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
      return res.json(await CatalogoService.update(req.user, req.params.id, req.body, imageUrl));
    } catch (error) {
      console.error("? [CatalogoController.update]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao atualizar producto." });
    }
  }

  async destroy(req, res) {
    try {
      return res.json(await CatalogoService.remove(req.user, req.params.id));
    } catch (error) {
      console.error("? [CatalogoController.destroy]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao eliminar producto." });
    }
  }

  async categories(req, res) {
    try {
      return res.json(await CatalogoService.listCategories(req.user));
    } catch (error) {
      console.error("? [CatalogoController.categories]:", error);
      return res.status(500).json({ error: "Erro ao listar categorias." });
    }
  }

  async storeCategory(req, res) {
    try {
      return res.status(201).json(await CatalogoService.createCategory(req.user, req.body.name));
    } catch (error) {
      console.error("? [CatalogoController.storeCategory]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao criar categoria." });
    }
  }

  async updateCategory(req, res) {
    try {
      return res.json(await CatalogoService.renameCategory(req.user, req.params.id, req.body.name));
    } catch (error) {
      console.error("? [CatalogoController.updateCategory]:", error);
      return res.status(500).json({ error: "Erro ao atualizar categoria." });
    }
  }

  async destroyCategory(req, res) {
    try {
      return res.json(await CatalogoService.deleteCategory(req.user, req.params.id));
    } catch (error) {
      console.error("? [CatalogoController.destroyCategory]:", error);
      return res.status(500).json({ error: "Erro ao eliminar categoria." });
    }
  }
}

module.exports = new CatalogoController();
