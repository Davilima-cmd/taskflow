const IaService = require("./service");
const { SUPPORTED_QUESTIONS } = require("./service");
const piloto = require("./piloto");

class IaController {
  /** POST /api/ia/consulta  { pergunta } */
  async consultar(req, res) {
    try {
      const pergunta = (req.body && (req.body.pergunta || req.body.question)) || "";
      return res.json(
        await IaService.answer(req.user, pergunta, {
          company_id: (req.body && req.body.company_id) || req.query.company_id,
          prazo_reposicao_dias:
            (req.body && req.body.prazo_reposicao_dias) ||
            req.query.prazo_reposicao_dias,
        }),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao consultar a IA gerencial." });
    }
  }

  /** GET /api/ia/consulta?pergunta=... */
  async consultarViaQuery(req, res) {
    try {
      return res.json(
        await IaService.answer(req.user, req.query.pergunta || "", {
          company_id: req.query.company_id,
          prazo_reposicao_dias: req.query.prazo_reposicao_dias,
        }),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao consultar a IA gerencial." });
    }
  }

  async ajuda(req, res) {
    return res.json({
      perguntas_suportadas: SUPPORTED_QUESTIONS,
      exemplo: { pergunta: "Quanto tenho a pagar nos próximos 30 dias?" },
    });
  }

  /**
   * GET /api/ia/alerta-compra — piloto do passo 8: alerta diário de
   * produtos acabando com sugestão de compra (Groq opcional; sem chave,
   * o alerta determinístico segue em modo degradado — ver piloto.js).
   * O piloto só alerta e sugere: nunca cria pedido, baixa ou move estoque.
   */
  async alertaCompra(req, res) {
    try {
      return res.json(
        await piloto.alertaCompra(req.user, {
          company_id: req.query.company_id,
          dias: req.query.dias,
          prazo_reposicao_dias: req.query.prazo_reposicao_dias,
        }),
      );
    } catch (error) {
      return res
        .status(error.statusCode || 500)
        .json({ error: error.message || "Erro ao gerar o alerta de compra." });
    }
  }
}

module.exports = new IaController();
