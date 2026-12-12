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

  async approve(req, res) {
    try {
      return res.json(
        await ComprasService.approve(req.user, req.params.id),
      );
    } catch (error) {
      console.error("[ComprasController.approve]:", error);
      return res
        .status(error.statusCode || 400)
        .json({ error: error.message || "Erro ao aprovar compra." });
    }
  }

  async reject(req, res) {
    try {
      return res.json(
        await ComprasService.reject(req.user, req.params.id, req.body.motivo),
      );
    } catch (error) {
      console.error("[ComprasController.reject]:", error);
      return res
        .status(error.statusCode || 400)
        .json({ error: error.message || "Erro ao rejeitar compra." });
    }
  }

  async receive(req, res) {
    try {
      return res.json(
        await ComprasService.receive(
          req.user,
          req.params.id,
          req.body?.itens || req.body?.items || [],
        ),
      );
    } catch (error) {
      console.error("[ComprasController.receive]:", error);
      return res
        .status(error.statusCode || 400)
        .json({ error: error.message || "Erro ao receber compra." });
    }
  }

  async transicoes(req, res) {
    try {
      const compra = await ComprasService.get(req.user, req.params.id);
      const permitido = CompraStateMachine.transicoesPermitidas(compra.status);
      return res.json({
        compra_id: compra.id,
        status_atual: compra.status,
        transicoes_permitidas: permitido,
      });
    } catch (error) {
      console.error("[ComprasController.transicoes]:", error);
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao consultar transições." });
    }
  }
}

const CompraStateMachine = require("./stateMachine");
module.exports = new ComprasController();
