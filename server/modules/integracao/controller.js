const IntegracaoService = require("./service");

class IntegracaoController {
  async listClientes(req, res) {
    try {
      const rows = await IntegracaoService.listClientes(
        req.user,
        req.query || {},
      );
      return res.json(rows);
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao listar clientes." });
    }
  }

  async showCliente(req, res) {
    try {
      const cliente = await IntegracaoService.getCliente(
        req.user,
        req.params.id,
      );
      return res.json(cliente);
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Cliente não encontrado." });
    }
  }

  async createCliente(req, res) {
    try {
      const cliente = await IntegracaoService.createCliente(req.user, req.body);
      return res.status(201).json(cliente);
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao criar cliente." });
    }
  }

  async updateCliente(req, res) {
    try {
      const cliente = await IntegracaoService.updateCliente(
        req.user,
        req.params.id,
        req.body,
      );
      return res.json(cliente);
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao atualizar cliente." });
    }
  }

  async deleteCliente(req, res) {
    try {
      const ok = await IntegracaoService.deleteCliente(req.user, req.params.id);
      return res.json(ok);
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao excluir cliente." });
    }
  }

  async listGruposCliente(req, res) {
    try {
      const items = await IntegracaoService.listGruposCliente(req.user);
      return res.json(items);
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao listar grupos." });
    }
  }

  async createGrupoCliente(req, res) {
    try {
      const item = await IntegracaoService.createGrupoCliente(
        req.user,
        req.body,
      );
      return res.status(201).json(item);
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao criar grupo." });
    }
  }
}

module.exports = new IntegracaoController();
