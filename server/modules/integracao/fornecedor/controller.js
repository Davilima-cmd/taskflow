const FornecedorService = require('./service');

const FornecedorController = {
  /**
   * POST /api/integracao/fornecedor
   */
  async create(req, res) {
    try {
      const fornecedor = await FornecedorService.create(req.user, req.body);
      res.status(201).json(fornecedor);
    } catch (err) {
      const statusCode = err.statusCode || 500;
      res.status(statusCode).json({ error: err.message });
    }
  },

  /**
   * GET /api/integracao/fornecedor/:id
   */
  async getById(req, res) {
    try {
      const fornecedor = await FornecedorService.getById(
        Number.parseInt(req.params.id, 10),
        req.user
      );
      res.json(fornecedor);
    } catch (err) {
      const statusCode = err.statusCode || 500;
      res.status(statusCode).json({ error: err.message });
    }
  },

  /**
   * GET /api/integracao/fornecedor (list with pagination)
   */
  async list(req, res) {
    try {
      const { search = '', page = '1', limit = '20' } = req.query;
      const result = await FornecedorService.list(req.user, {
        search,
        page,
        limit,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  },

  /**
   * PATCH /api/integracao/fornecedor/:id
   */
  async update(req, res) {
    try {
      const fornecedor = await FornecedorService.update(
        req.user,
        Number.parseInt(req.params.id, 10),
        req.body
      );
      res.json(fornecedor);
    } catch (err) {
      const statusCode = err.statusCode || 500;
      res.status(statusCode).json({ error: err.message });
    }
  },

  /**
   * DELETE /api/integracao/fornecedor/:id (soft delete)
   */
  async delete(req, res) {
    try {
      const result = await FornecedorService.delete(
        req.user,
        Number.parseInt(req.params.id, 10)
      );
      res.json(result);
    } catch (err) {
      const statusCode = err.statusCode || 500;
      res.status(statusCode).json({ error: err.message });
    }
  },
};

module.exports = FornecedorController;
