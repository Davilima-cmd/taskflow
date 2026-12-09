const FinanceiroService = require("./service");

class FinanceiroController {
  async index(req, res) {
    try {
      const records = await FinanceiroService.list(req.user, req.query || {});
      return res.json(records);
    } catch (error) {
      console.error("? [FinanceiroController.index]:", error);
      return res.status(error.statusCode || 500).json({ error: error.message || "Erro ao listar lan?amentos." });
    }
  }

  async summary(req, res) {
    try {
      return res.json(await FinanceiroService.summary(req.user));
    } catch (error) {
      console.error("? [FinanceiroController.summary]:", error);
      return res.status(error.statusCode || 500).json({ error: error.message || "Erro na s?ntese financeira." });
    }
  }

  async show(req, res) {
    try {
      const record = await FinanceiroRepositoryFind(req);
      if (!record) return res.status(404).json({ error: "Lan?a?amento n?o encontrado." });
      return res.json(record);
    } catch (error) {
      console.error("? [FinanceiroController.show]:", error);
      return res.status(500).json({ error: "Erro ao buscar lan?amento." });
    }
  }

  async store(req, res) {
    try {
      const record = await FinanceiroService.create(req.user, req.body);
      return res.status(201).json(record);
    } catch (error) {
      console.error("? [FinanceiroController.store]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao criar lan?amento." });
    }
  }

  async update(req, res) {
    try {
      const record = await FinanceiroService.update(req.user, req.params.id, req.body);
      return res.json(record);
    } catch (error) {
      console.error("? [FinanceiroController.update]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao atualizar lan?amento." });
    }
  }

  async markPaid(req, res) {
    try {
      return res.json(
        await FinanceiroService.markPaid(req.user, req.params.id, {
          forma_pagamento: req.body && req.body.forma_pagamento,
        }),
      );
    } catch (error) {
      console.error("? [FinanceiroController.markPaid]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao marcar como pago." });
    }
  }

  async cancel(req, res) {
    try {
      return res.json(await FinanceiroService.cancel(req.user, req.params.id));
    } catch (error) {
      console.error("? [FinanceiroController.cancel]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao cancelar lan?amento." });
    }
  }

  async destroy(req, res) {
    try {
      return res.json(await FinanceiroService.remove(req.user, req.params.id));
    } catch (error) {
      console.error("? [FinanceiroController.destroy]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao eliminar lan?amento." });
    }
  }
}

async function FinanceiroRepositoryFind(req) {
  return require("./repository").find(req.params.id, req.user.company_id || null);
}

module.exports = new FinanceiroController();
