const IaService = require("./service");
const { SUPPORTED_QUESTIONS } = require("./service");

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
}

module.exports = new IaController();
