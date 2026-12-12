const IndustriaService = require("./service");

class IndustriaController {
  // -- Fichas técnicas -------------------------------------------------------
  async listFichas(req, res) {
    try {
      return res.json(
        await IndustriaService.listFichas(req.user, req.query || {}),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao listar fichas técnicas." });
    }
  }

  async showFicha(req, res) {
    try {
      return res.json(await IndustriaService.getFicha(req.user, req.params.id));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao buscar ficha técnica." });
    }
  }

  async createFicha(req, res) {
    try {
      return res
        .status(201)
        .json(await IndustriaService.createFicha(req.user, req.body));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao criar ficha técnica." });
    }
  }

  async updateFicha(req, res) {
    try {
      return res.json(
        await IndustriaService.updateFicha(req.user, req.params.id, req.body),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao atualizar ficha técnica." });
    }
  }

  async removeFicha(req, res) {
    try {
      return res.json(await IndustriaService.removeFicha(req.user, req.params.id));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao remover ficha técnica." });
    }
  }

  // -- Ordens de produção ----------------------------------------------------
  async listOrdens(req, res) {
    try {
      return res.json(
        await IndustriaService.listOrdens(req.user, req.query || {}),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao listar ordens de produção." });
    }
  }

  async showOrdem(req, res) {
    try {
      return res.json(await IndustriaService.getOrdem(req.user, req.params.id));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao buscar ordem de produção." });
    }
  }

  async createOrdem(req, res) {
    try {
      return res
        .status(201)
        .json(await IndustriaService.createOrdem(req.user, req.body));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao criar ordem de produção." });
    }
  }

  async iniciarOrdem(req, res) {
    try {
      return res.json(
        await IndustriaService.iniciarOrdem(req.user, req.params.id),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao iniciar ordem de produção." });
    }
  }

  async cancelarOrdem(req, res) {
    try {
      return res.json(
        await IndustriaService.cancelarOrdem(req.user, req.params.id),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao cancelar ordem de produção." });
    }
  }

  async calcularInsumos(req, res) {
    try {
      return res.json(
        await IndustriaService.calcularInsumos(req.user, req.params.id),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao calcular insumos da ordem." });
    }
  }

  // -- Apontamentos ----------------------------------------------------------
  async listApontamentos(req, res) {
    try {
      return res.json(
        await IndustriaService.listApontamentos(req.user, req.params.id),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao listar apontamentos." });
    }
  }

  async apontarProducao(req, res) {
    try {
      return res
        .status(201)
        .json(
          await IndustriaService.apontarProducao(
            req.user,
            req.params.id,
            req.body,
          ),
        );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao apontar produção." });
    }
  }

  // -- Planejamento ----------------------------------------------------------
  async planejamento(req, res) {
    try {
      return res.json(await IndustriaService.planejamento(req.user));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao gerar planejamento." });
    }
  }
}

module.exports = new IndustriaController();
