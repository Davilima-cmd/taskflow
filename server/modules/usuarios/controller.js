const UsuariosService = require("./service");

class UsuariosController {
  async index(req, res) {
    try {
      return res.json(await UsuariosService.list(req.user));
    } catch (error) {
      console.error("? [UsuariosController.index]:", error);
      return res.status(500).json({ error: "Erro ao listar usu?rios." });
    }
  }

  async store(req, res) {
    try {
      const result = await UsuariosService.create(req.user, req.body);
      return res.status(201).json(result);
    } catch (error) {
      console.error("? [UsuariosController.store]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao criar usu?rio." });
    }
  }

  async update(req, res) {
    try {
      return res.json(await UsuariosService.update(req.user, req.params.id, req.body));
    } catch (error) {
      console.error("? [UsuariosController.update]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao atualizar usu?rio." });
    }
  }

  async toggleStatus(req, res) {
    try {
      return res.json(await UsuariosService.toggleStatus(req.user, req.params.id));
    } catch (error) {
      console.error("? [UsuariosController.toggleStatus]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao actualizar usu?rio." });
    }
  }

  async destroy(req, res) {
    try {
      return res.json(await UsuariosService.remove(req.user, req.params.id));
    } catch (error) {
      console.error("? [UsuariosController.destroy]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao eliminar usu?rio." });
    }
  }

  async me(req, res) {
    try {
      return res.json({ user: req.user });
    } catch (error) {
      return res.status(500).json({ error: "Erro ao carregar perfil." });
    }
  }

  async updateProfile(req, res) {
    try {
      return res.json(await UsuariosService.updateProfile(req.user, req.body));
    } catch (error) {
      console.error("? [UsuariosController.updateProfile]:", error);
      return res.status(500).json({ error: "Erro ao atualizar perfil." });
    }
  }

  async changePassword(req, res) {
    try {
      return res.json(await UsuariosService.changePassword(req.user, req.body));
    } catch (error) {
      console.error("? [UsuariosController.changePassword]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao atualizar a senha." });
    }
  }
}
module.exports = new UsuariosController();
