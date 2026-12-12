const EstoqueService = require("./service");
const BalancoService = require("./balancoService");

class EstoqueController {
  async listProdutos(req, res) {
    try {
      return res.json(
        await EstoqueService.listProdutos(req.user, req.query || {}),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao listar produtos." });
    }
  }

  async createProduto(req, res) {
    try {
      return res
        .status(201)
        .json(await EstoqueService.createProduto(req.user, req.body));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao criar produto." });
    }
  }

  async updateProduto(req, res) {
    try {
      return res.json(
        await EstoqueService.updateProduto(req.user, req.params.id, req.body),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao atualizar produto." });
    }
  }

  async deleteProduto(req, res) {
    try {
      return res.json(
        await EstoqueService.deleteProduto(req.user, req.params.id),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao remover produto." });
    }
  }

  async listArmazens(req, res) {
    try {
      return res.json(await EstoqueService.listArmazens(req.user));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao listar armazéns." });
    }
  }

  async createArmazem(req, res) {
    try {
      return res
        .status(201)
        .json(await EstoqueService.createArmazem(req.user, req.body));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao criar armazém." });
    }
  }

  async listSaldos(req, res) {
    try {
      return res.json(
        await EstoqueService.listSaldos(req.user, req.query || {}),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao listar saldos." });
    }
  }

  async registrarMovimento(req, res) {
    try {
      return res
        .status(201)
        .json(await EstoqueService.registrarMovimento(req.user, req.body));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao registrar movimento." });
    }
  }
  async listMovimentos(req, res) {
    try {
      return res.json(
        await EstoqueService.listMovimentos(req.user, req.query || {}),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao listar movimentos." });
    }
  }

  async listAbaixoMinimo(req, res) {
    try {
      return res.json(await EstoqueService.listAbaixoMinimo(req.user));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao listar produtos abaixo do mínimo." });
    }
  }

  async sugestaoCompra(req, res) {
    try {
      return res.json(
        await EstoqueService.sugestaoCompra(req.user, req.query || {}),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao gerar sugestão de compra." });
    }
  }

  async reprocessarEstoque(req, res) {
    try {
      return res.json(
        await EstoqueService.reprocessarEstoque(req.user, req.body || {}),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao reprocessar o estoque." });
    }
  }

  async listBalancos(req, res) {
    try {
      return res.json(
        await BalancoService.listBalancos(req.user, req.query || {}),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao listar balanços." });
    }
  }

  async getBalanco(req, res) {
    try {
      return res.json(
        await BalancoService.getBalanco(req.user, req.params.id),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao consultar balanço." });
    }
  }

  async createBalanco(req, res) {
    try {
      return res
        .status(201)
        .json(await BalancoService.createBalanco(req.user, req.body));
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao criar balanço." });
    }
  }

  async conferirBalanco(req, res) {
    try {
      return res.json(
        await BalancoService.conferirBalanco(req.user, req.params.id),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao conferir balanço." });
    }
  }

  async aplicarBalanco(req, res) {
    try {
      return res.json(
        await BalancoService.aplicarBalanco(req.user, req.params.id),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao aplicar balanço." });
    }
  }

  async cancelarBalanco(req, res) {
    try {
      return res.json(
        await BalancoService.cancelarBalanco(req.user, req.params.id),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao cancelar balanço." });
    }
  }

  async atualizarItemBalanco(req, res) {
    try {
      return res.json(
        await BalancoService.atualizarItemBalanco(
          req.user,
          req.params.id,
          req.params.itemId,
          req.body && req.body.quantidade_contada,
        ),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao editar contagem do balanço." });
    }
  }
}

module.exports = new EstoqueController();
