const AutoAtendimentoService = require("./service");

class AutoAtendimentoController {
  // Public: ficha de configuraci?n p?blica (tienda, PIX, cat?logo)
  async publicConfig(req, res) {
    try {
      return res.json(await AutoAtendimentoService.publicConfig());
    } catch (error) {
      console.error("? [SelfOrder.publicConfig]:", error);
      return res.status(500).json({ error: "Erro ao cargar la tienda." });
    }
  }

  // Public: env?o de pedido del cliente
  async submitOrder(req, res) {
    try {
      return res.status(201).json(await AutoAtendimentoService.submitOrder(req.body));
    } catch (error) {
      console.error("? [SelfOrder.submitOrder]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao receber o pedido." });
    }
  }

  // Public: upload de comprobante de pago
  async submitReceipt(req, res) {
    try {
      const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
      return res.status(201).json(await AutoAtendimentoService.submitReceipt(req.body, imageUrl));
    } catch (error) {
      if (req.file?.path) {
        const fs = require("node:fs");
        if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      }
      console.error("? [SelfOrder.submitReceipt]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao enviar o comprobante." });
    }
  }

  // Public: acompanhamento do pedido pelo cliente (número + telefone)
  async trackOrder(req, res) {
    try {
      return res.json(
        await AutoAtendimentoService.trackOrder({
          pedido_id: req.query.pedido || req.query.pedido_id,
          telefone: req.query.telefone || req.query.phone,
        }),
      );
    } catch (error) {
      console.error("[SelfOrder.trackOrder]:", error);
      return res
        .status(error.statusCode || 404)
        .json({ error: error.message || "Pedido não encontrado." });
    }
  }

  // Admin: lista de pedidos autoatendimento
  async index(req, res) {
    try {
      return res.json(await AutoAtendimentoService.listOrders(req.user, req.query.status || null));
    } catch (error) {
      console.error("? [AutoAtendimentoController.index]:", error);
      return res.status(500).json({ error: "Erro ao listar pedidos." });
    }
  }

  async show(req, res) {
    try {
      return res.json(await AutoAtendimentoService.getOrderWithReceipts(req.user, req.params.id));
    } catch (error) {
      console.error("? [AutoAtendimentoController.show]:", error);
      return res.status(error.statusCode || 404).json({ error: error.message || "Pedido n?o encontrado." });
    }
  }

  async summary(req, res) {
    try {
      return res.json(await AutoAtendimentoService.summary(req.user));
    } catch (error) {
      console.error("? [AutoAtendimentoController.summary]:", error);
      return res.status(500).json({ error: "Erro ao calcular resumo." });
    }
  }

  async validateReceipt(req, res) {
    try {
      return res.json(await AutoAtendimentoService.validateReceipt(req.user, req.params.id, req.body.status));
    } catch (error) {
      console.error("? [AutoAtendimentoController.validateReceipt]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao validar comprobante." });
    }
  }

  async markPaid(req, res) {
    try {
      return res.json(await AutoAtendimentoService.markOrderPaid(req.user, req.params.id));
    } catch (error) {
      console.error("? [AutoAtendimentoController.markPaid]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao autorizar pagamento." });
    }
  }
}
module.exports = new AutoAtendimentoController();
