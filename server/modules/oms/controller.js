const OmsService = require("./service");

function erroRes(res, error, fallback) {
  return res
    .status(error.statusCode || 500)
    .json({ error: error.message || fallback });
}

class OmsController {
  // -- Agenda / Monitor / Cozinha --------------------------------------------
  async agenda(req, res) {
    try {
      return res.json(await OmsService.agenda(req.user, req.query || {}));
    } catch (error) {
      return erroRes(res, error, "Erro ao listar agenda de distribuição.");
    }
  }

  async monitor(req, res) {
    try {
      return res.json(await OmsService.monitor(req.user));
    } catch (error) {
      return erroRes(res, error, "Erro ao carregar monitor de expedição.");
    }
  }

  async filaCozinha(req, res) {
    try {
      return res.json(await OmsService.filaCozinha(req.user, req.query || {}));
    } catch (error) {
      return erroRes(res, error, "Erro ao carregar fila da cozinha.");
    }
  }

  // -- Zonas ------------------------------------------------------------------
  async listZonas(req, res) {
    try {
      return res.json(await OmsService.listZonas(req.user, req.query || {}));
    } catch (error) {
      return erroRes(res, error, "Erro ao listar zonas.");
    }
  }

  async showZona(req, res) {
    try {
      return res.json(await OmsService.getZona(req.user, req.params.id));
    } catch (error) {
      return erroRes(res, error, "Erro ao buscar zona.");
    }
  }

  async createZona(req, res) {
    try {
      return res
        .status(201)
        .json(await OmsService.createZona(req.user, req.body));
    } catch (error) {
      return erroRes(res, error, "Erro ao criar zona.");
    }
  }

  async updateZona(req, res) {
    try {
      return res.json(
        await OmsService.updateZona(req.user, req.params.id, req.body),
      );
    } catch (error) {
      return erroRes(res, error, "Erro ao atualizar zona.");
    }
  }

  async removeZona(req, res) {
    try {
      return res.json(await OmsService.removeZona(req.user, req.params.id));
    } catch (error) {
      return erroRes(res, error, "Erro ao remover zona.");
    }
  }

  // -- Áreas ------------------------------------------------------------------
  async listAreas(req, res) {
    try {
      const filters = { ...(req.query || {}) };
      if (req.params.zonaId) filters.zona_id = req.params.zonaId;
      return res.json(await OmsService.listAreas(req.user, filters));
    } catch (error) {
      return erroRes(res, error, "Erro ao listar áreas.");
    }
  }

  async showArea(req, res) {
    try {
      return res.json(await OmsService.getArea(req.user, req.params.id));
    } catch (error) {
      return erroRes(res, error, "Erro ao buscar área.");
    }
  }

  async createArea(req, res) {
    try {
      return res
        .status(201)
        .json(await OmsService.createArea(req.user, req.body));
    } catch (error) {
      return erroRes(res, error, "Erro ao criar área.");
    }
  }

  async updateArea(req, res) {
    try {
      return res.json(
        await OmsService.updateArea(req.user, req.params.id, req.body),
      );
    } catch (error) {
      return erroRes(res, error, "Erro ao atualizar área.");
    }
  }

  async removeArea(req, res) {
    try {
      return res.json(await OmsService.removeArea(req.user, req.params.id));
    } catch (error) {
      return erroRes(res, error, "Erro ao remover área.");
    }
  }

  // -- Pontos -----------------------------------------------------------------
  async listPontos(req, res) {
    try {
      return res.json(await OmsService.listPontos(req.user, req.query || {}));
    } catch (error) {
      return erroRes(res, error, "Erro ao listar pontos.");
    }
  }

  async showPonto(req, res) {
    try {
      return res.json(await OmsService.getPonto(req.user, req.params.id));
    } catch (error) {
      return erroRes(res, error, "Erro ao buscar ponto.");
    }
  }

  async createPonto(req, res) {
    try {
      return res
        .status(201)
        .json(await OmsService.createPonto(req.user, req.body));
    } catch (error) {
      return erroRes(res, error, "Erro ao criar ponto.");
    }
  }

  async updatePonto(req, res) {
    try {
      return res.json(
        await OmsService.updatePonto(req.user, req.params.id, req.body),
      );
    } catch (error) {
      return erroRes(res, error, "Erro ao atualizar ponto.");
    }
  }

  async removePonto(req, res) {
    try {
      return res.json(await OmsService.removePonto(req.user, req.params.id));
    } catch (error) {
      return erroRes(res, error, "Erro ao remover ponto.");
    }
  }

  // -- Veículos ---------------------------------------------------------------
  async listVeiculos(req, res) {
    try {
      return res.json(await OmsService.listVeiculos(req.user, req.query || {}));
    } catch (error) {
      return erroRes(res, error, "Erro ao listar veículos.");
    }
  }

  async showVeiculo(req, res) {
    try {
      return res.json(await OmsService.getVeiculo(req.user, req.params.id));
    } catch (error) {
      return erroRes(res, error, "Erro ao buscar veículo.");
    }
  }

  async createVeiculo(req, res) {
    try {
      return res
        .status(201)
        .json(await OmsService.createVeiculo(req.user, req.body));
    } catch (error) {
      return erroRes(res, error, "Erro ao criar veículo.");
    }
  }

  async updateVeiculo(req, res) {
    try {
      return res.json(
        await OmsService.updateVeiculo(req.user, req.params.id, req.body),
      );
    } catch (error) {
      return erroRes(res, error, "Erro ao atualizar veículo.");
    }
  }

  async removeVeiculo(req, res) {
    try {
      return res.json(await OmsService.removeVeiculo(req.user, req.params.id));
    } catch (error) {
      return erroRes(res, error, "Erro ao remover veículo.");
    }
  }

  // -- Motoristas -------------------------------------------------------------
  async listMotoristas(req, res) {
    try {
      return res.json(
        await OmsService.listMotoristas(req.user, req.query || {}),
      );
    } catch (error) {
      return erroRes(res, error, "Erro ao listar motoristas.");
    }
  }

  async showMotorista(req, res) {
    try {
      return res.json(await OmsService.getMotorista(req.user, req.params.id));
    } catch (error) {
      return erroRes(res, error, "Erro ao buscar motorista.");
    }
  }

  async createMotorista(req, res) {
    try {
      return res
        .status(201)
        .json(await OmsService.createMotorista(req.user, req.body));
    } catch (error) {
      return erroRes(res, error, "Erro ao criar motorista.");
    }
  }

  async updateMotorista(req, res) {
    try {
      return res.json(
        await OmsService.updateMotorista(req.user, req.params.id, req.body),
      );
    } catch (error) {
      return erroRes(res, error, "Erro ao atualizar motorista.");
    }
  }

  async removeMotorista(req, res) {
    try {
      return res.json(
        await OmsService.removeMotorista(req.user, req.params.id),
      );
    } catch (error) {
      return erroRes(res, error, "Erro ao remover motorista.");
    }
  }

  // -- Rotas ------------------------------------------------------------------
  async listRotas(req, res) {
    try {
      return res.json(await OmsService.listRotas(req.user, req.query || {}));
    } catch (error) {
      return erroRes(res, error, "Erro ao listar rotas.");
    }
  }

  async showRota(req, res) {
    try {
      return res.json(await OmsService.getRota(req.user, req.params.id));
    } catch (error) {
      return erroRes(res, error, "Erro ao buscar rota.");
    }
  }

  async createRota(req, res) {
    try {
      return res
        .status(201)
        .json(await OmsService.criarRota(req.user, req.body));
    } catch (error) {
      return erroRes(res, error, "Erro ao criar rota.");
    }
  }

  async cancelarRota(req, res) {
    try {
      return res.json(await OmsService.cancelarRota(req.user, req.params.id));
    } catch (error) {
      return erroRes(res, error, "Erro ao cancelar rota.");
    }
  }

  async atualizarParada(req, res) {
    try {
      return res.json(
        await OmsService.atualizarParada(
          req.user,
          req.params.rotaId,
          req.params.paradaId,
          req.body,
        ),
      );
    } catch (error) {
      return erroRes(res, error, "Erro ao atualizar parada.");
    }
  }

  async atualizarEntrega(req, res) {
    try {
      return res.json(
        await OmsService.atualizarEntrega(
          req.user,
          req.params.rotaId,
          req.params.paradaId,
          req.body,
        ),
      );
    } catch (error) {
      return erroRes(res, error, "Erro ao atualizar entrega.");
    }
  }

  // -- App do motorista -------------------------------------------------------
  async minhaRota(req, res) {
    try {
      return res.json(await OmsService.rotaDoMotorista(req.user));
    } catch (error) {
      return erroRes(res, error, "Erro ao carregar rota do motorista.");
    }
  }

  // -- Separação --------------------------------------------------------------
  async listOrdensSeparacao(req, res) {
    try {
      return res.json(
        await OmsService.listOrdensSeparacao(req.user, req.query || {}),
      );
    } catch (error) {
      return erroRes(res, error, "Erro ao listar ordens de separação.");
    }
  }

  async showOrdemSeparacao(req, res) {
    try {
      return res.json(
        await OmsService.getOrdemSeparacao(req.user, req.params.id),
      );
    } catch (error) {
      return erroRes(res, error, "Erro ao buscar ordem de separação.");
    }
  }

  async createOrdemSeparacao(req, res) {
    try {
      return res
        .status(201)
        .json(
          await OmsService.criarOrdemSeparacao(
            req.user,
            req.params.rotaId,
            req.body,
          ),
        );
    } catch (error) {
      return erroRes(res, error, "Erro ao criar ordem de separação.");
    }
  }

  async iniciarSeparacao(req, res) {
    try {
      return res.json(
        await OmsService.iniciarSeparacao(req.user, req.params.id),
      );
    } catch (error) {
      return erroRes(res, error, "Erro ao iniciar separação.");
    }
  }

  async concluirSeparacao(req, res) {
    try {
      return res.json(
        await OmsService.concluirSeparacao(
          req.user,
          req.params.id,
          req.body,
        ),
      );
    } catch (error) {
      return erroRes(res, error, "Erro ao concluir separação.");
    }
  }

  async cancelarSeparacao(req, res) {
    try {
      return res.json(
        await OmsService.cancelarSeparacao(req.user, req.params.id),
      );
    } catch (error) {
      return erroRes(res, error, "Erro ao cancelar separação.");
    }
  }
}

module.exports = new OmsController();
