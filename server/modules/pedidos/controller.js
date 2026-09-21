const PedidosService = require("./service");

class PedidosController {
  async board(req, res) {
    try {
      return res.json(await PedidosService.getBoard(req.user));
    } catch (error) {
      console.error("? [PedidosController.board]:", error);
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao cargar o quadro." });
    }
  }

  async index(req, res) {
    try {
      return res.json(
        await PedidosService.listOrders(req.user, req.query || {}),
      );
    } catch (error) {
      console.error("? [PedidosController.index]:", error);
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao listar pedidos." });
    }
  }

  async show(req, res) {
    try {
      return res.json(await PedidosService.getOrder(req.user, req.params.id));
    } catch (error) {
      console.error("? [PedidosController.show]:", error);
      return res
        .status(error.statusCode || 404)
        .json({ error: error.message || "Pedido n?o encontrado." });
    }
  }

  async store(req, res) {
    try {
      const order = await PedidosService.createOrder(req.user, req.body);
      return res.status(201).json(order);
    } catch (error) {
      console.error("? [PedidosController.store]:", error);
      return res
        .status(error.statusCode || 400)
        .json({ error: error.message || "Erro ao criar pedido." });
    }
  }

  async update(req, res) {
    try {
      return res.json(
        await PedidosService.updateOrder(req.user, req.params.id, req.body),
      );
    } catch (error) {
      console.error("? [PedidosController.update]:", error);
      return res
        .status(error.statusCode || 400)
        .json({ error: error.message || "Erro ao atualizar pedido." });
    }
  }

  async destroy(req, res) {
    try {
      return res.json(
        await PedidosService.deleteOrder(req.user, req.params.id),
      );
    } catch (error) {
      console.error("? [PedidosController.destroy]:", error);
      return res
        .status(error.statusCode || 400)
        .json({ error: error.message || "Erro ao eliminar pedido." });
    }
  }

  async move(req, res) {
    try {
      return res.json(
        await PedidosService.moveOrder(
          req.user,
          req.params.id,
          req.body.column_id,
        ),
      );
    } catch (error) {
      console.error("? [PedidosController.move]:", error);
      return res
        .status(error.statusCode || 400)
        .json({ error: error.message || "Erro ao mover pedido." });
    }
  }

  async activities(req, res) {
    try {
      return res.json(
        await PedidosRepositoryActivities(
          req.params.id,
          req.user.company_id || null,
        ),
      );
    } catch (error) {
      console.error("? [PedidosController.activities]:", error);
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao buscar atividades." });
    }
  }

  async addSubtask(req, res) {
    try {
      const { title } = req.body;
      if (!title || !String(title || "").trim()) {
        return res
          .status(400)
          .json({ error: "O t?tulo da subtarea ? obrigatorio." });
      }
      return res
        .status(201)
        .json(
          await PedidosService.addSubtasks(
            req.user,
            req.params.id,
            title.trim(),
          ),
        );
    } catch (error) {
      console.error("? [PedidosController.addSubtask]:", error);
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao criar subtarea." });
    }
  }

  async toggleSubtask(req, res) {
    try {
      const isCompleted = req.body.is_completed ? 1 : 0;
      return res.json(
        await PedidosService.toggleSubtask(
          req.user,
          req.params.subtaskId,
          isCompleted,
        ),
      );
    } catch (error) {
      console.error("? [PedidosController.toggleSubtask]:", error);
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao alternar subtarea." });
    }
  }

  async deleteSubtask(req, res) {
    try {
      return res.json(
        await PedidosService.deleteSubtask(req.user, req.params.subtaskId),
      );
    } catch (error) {
      console.error("? [PedidosController.deleteSubtask]:", error);
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao eliminar subtarea." });
    }
  }
}

async function PedidosRepositoryActivities(taskId, companyId = null) {
  return require("./repository").activitiesForTask(taskId, companyId);
}

module.exports = new PedidosController();
