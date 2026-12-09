const FinanceiroService = require("./service");
const ConciliacaoService = require("./conciliacaoService");
const RelatoriosService = require("./relatorios");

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

  // --- Conciliação bancária (Passo 5) -------------------------------------
  // Sem requirePermission por decisão de coordenação: o Passo 6 (painel de
  // permissões) aplica o enforcement depois — ver relatório do Passo 5.

  async importarOfx(req, res) {
    try {
      const result = await ConciliacaoService.importarOfx(req.user, req.body || {});
      return res.status(201).json(result);
    } catch (error) {
      console.error("? [FinanceiroController.importarOfx]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao importar OFX." });
    }
  }

  async listarImports(req, res) {
    try {
      return res.json(await ConciliacaoService.listarImportacoes(req.user, req.query || {}));
    } catch (error) {
      console.error("? [FinanceiroController.listarImports]:", error);
      return res.status(error.statusCode || 500).json({ error: error.message || "Erro ao listar importa?es OFX." });
    }
  }

  async listarLinhas(req, res) {
    try {
      return res.json(await ConciliacaoService.listarLinhas(req.user, req.query || {}));
    } catch (error) {
      console.error("? [FinanceiroController.listarLinhas]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao listar linhas OFX." });
    }
  }

  async confirmarCasamento(req, res) {
    try {
      return res.json(
        await ConciliacaoService.confirmarCasamento(req.user, req.params.linhaId, req.body || {}),
      );
    } catch (error) {
      console.error("? [FinanceiroController.confirmarCasamento]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao confirmar casamento." });
    }
  }

  async rejeitarCasamento(req, res) {
    try {
      return res.json(
        await ConciliacaoService.rejeitarCasamento(req.user, req.params.linhaId, req.body || {}),
      );
    } catch (error) {
      console.error("? [FinanceiroController.rejeitarCasamento]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao rejeitar casamento." });
    }
  }

  async reabrirLinha(req, res) {
    try {
      return res.json(await ConciliacaoService.reabrirLinha(req.user, req.params.linhaId));
    } catch (error) {
      console.error("? [FinanceiroController.reabrirLinha]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao reabrir linha." });
    }
  }

  // --- Relatórios (Passo 5) -------------------------------------------------

  async relatorioCaixa(req, res) {
    try {
      return res.json(await RelatoriosService.relatorioCaixa(req.user, req.query || {}));
    } catch (error) {
      console.error("? [FinanceiroController.relatorioCaixa]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro no relatório de caixa." });
    }
  }

  async relatorioInadimplencia(req, res) {
    try {
      return res.json(await RelatoriosService.relatorioInadimplencia(req.user, req.query || {}));
    } catch (error) {
      console.error("? [FinanceiroController.relatorioInadimplencia]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro no relatório de inadimplência." });
    }
  }

  async relatorioFaturamento(req, res) {
    try {
      return res.json(await RelatoriosService.relatorioFaturamento(req.user, req.query || {}));
    } catch (error) {
      console.error("? [FinanceiroController.relatorioFaturamento]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro no relatório de faturamento." });
    }
  }
}

async function FinanceiroRepositoryFind(req) {
  return require("./repository").find(req.params.id, req.user.company_id || null);
}

module.exports = new FinanceiroController();
