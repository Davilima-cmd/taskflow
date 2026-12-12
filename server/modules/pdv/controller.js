// ============================================================================
// OPERACAO DE LOJA - PDV de balcao (Passo 9 do plano de realinhamento).
//
// Modulo ISOLADO: venda presencial de balcao. Nao faz parte da ideia
// original do sistema (controle de producao + entrega + autoatendimento) e
// nenhum outro modulo importa este modulo - so server/index.js o monta em
// /api/pdv. O PDV depende de pedidos (cria o pedido da venda) e de
// financeiro (baixa do recebimento), mas o nucleo nao depende dele.
//
// Decisao PENDENTE para o Davi: manter isolado como operacao de loja ou
// remover. Ver docs/operacao-de-loja.md. Nao remover nada sem essa decisao.
// ============================================================================

const PdvService = require("./service");

class PdvController {
  async products(req, res) {
    try {
      return res.json(await PdvService.products(req.user));
    } catch (error) {
      console.error("? [PdvController.products]:", error);
      return res.status(500).json({ error: "Erro ao listar productos." });
    }
  }

  async customers(req, res) {
    try {
      return res.json(await PdvService.customers(req.user, req.query.search));
    } catch (error) {
      console.error("? [PdvController.customers]:", error);
      return res.status(500).json({ error: "Erro ao listar clientes." });
    }
  }

  async createCustomer(req, res) {
    try {
      return res.status(201).json(await PdvService.createCustomer(req.user, req.body));
    } catch (error) {
      console.error("? [PdvController.createCustomer]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao criar cliente." });
    }
  }

  async sellers(req, res) {
    try {
      return res.json(await PdvService.sellers(req.user));
    } catch (error) {
      console.error("? [PdvController.sellers]:", error);
      return res.status(500).json({ error: "Erro ao listar vendedores." });
    }
  }

  async checkout(req, res) {
    try {
      const order = await PdvService.checkout(req.user, req.body);
      return res.status(201).json(order);
    } catch (error) {
      console.error("? [PdvController.checkout]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao fechar a venda." });
    }
  }

  async pay(req, res) {
    try {
      return res.json(await PdvService.payOrder(req.user, req.params.id));
    } catch (error) {
      console.error("? [PdvController.pay]:", error);
      return res.status(error.statusCode || 400).json({ error: error.message || "Erro ao registrar o pagamento." });
    }
  }

  async summary(req, res) {
    try {
      return res.json(await PdvService.summary(req.user));
    } catch (error) {
      console.error("? [PdvController.summary]:", error);
      return res.status(500).json({ error: "Erro ao calcular resumo do caixa." });
    }
  }
}
module.exports = new PdvController();
