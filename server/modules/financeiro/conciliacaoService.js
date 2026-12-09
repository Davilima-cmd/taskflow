const FinanceiroRepository = require("./repository");
const FinanceiroService = require("./service");
const ConciliacaoRepository = require("./conciliacaoRepository");
const {
  parseOfx,
  casarAutomaticamente,
  sugerirCasamentos,
} = require("./ofx");

function erro(message, statusCode) {
  return Object.assign(new Error(message), { statusCode });
}

const ConciliacaoService = {
  /**
   * Importa um arquivo OFX: parseia, grava a importação + as linhas
   * novas (FITID já importado para a conta é ignorado), casa
   * automaticamente os exatos/por identificador (com baixa do título,
   * origem "conciliacao") e salva os prováveis como sugestão.
   *
   * A baixa automática de uma linha nunca derruba a importação inteira:
   * se a baixa falhar, a linha fica PENDENTE e o erro vai para o resumo.
   */
  async importarOfx(user, { nome_arquivo = null, conteudo = "" } = {}) {
    const companyId = user.company_id || null;
    if (!conteudo || typeof conteudo !== "string" || !conteudo.trim()) {
      throw erro("O conteúdo do arquivo OFX é obrigatório.", 400);
    }
    if (conteudo.length > 2000000) {
      throw erro("Arquivo OFX muito grande (limite de 2 MB).", 400);
    }

    const parsed = parseOfx(conteudo);
    const existentes = await ConciliacaoRepository.fitidsExistentes(
      companyId,
      parsed.conta,
      parsed.transacoes.map((t) => t.fitid),
    );

    const novas = parsed.transacoes.filter(
      (t) => !t.fitid || !existentes.has(String(t.fitid)),
    );
    const duplicadas = parsed.transacoes.length - novas.length;

    const importacao = await ConciliacaoRepository.criarImportacao({
      companyId,
      nomeArquivo: nome_arquivo,
      banco: parsed.banco,
      conta: parsed.conta,
      dataInicio: parsed.dataInicio,
      dataFim: parsed.dataFim,
      totalLinhas: novas.length,
    });

    const linhas = await ConciliacaoRepository.inserirLinhas(
      importacao.id,
      companyId,
      novas.map((t) => ({ ...t, conta: parsed.conta })),
    );

    // Títulos em aberto para casar (receber e pagar, sem filtro de tipo).
    const titulos = await FinanceiroRepository.list({
      companyId,
      kind: null,
      limit: 2000,
    });

    const automaticos = casarAutomaticamente(linhas, titulos);
    const porLinha = new Map(automaticos.map((c) => [c.linhaId, c]));
    const baixados = [];
    const erros = [];
    for (const casamento of automaticos) {
      try {
        await FinanceiroService.markPaid(user, casamento.tituloId, {
          origem: "conciliacao",
        });
        await ConciliacaoRepository.marcarCasada(
          casamento.linhaId,
          companyId,
          casamento.tituloId,
        );
        baixados.push(casamento);
      } catch (err) {
        erros.push({
          linhaId: casamento.linhaId,
          tituloId: casamento.tituloId,
          erro: err.message,
        });
      }
    }

    const sugestoes = sugerirCasamentos(linhas, titulos, automaticos);
    for (const sugestao of sugestoes) {
      if (porLinha.has(sugestao.linhaId)) continue;
      await ConciliacaoRepository.salvarSugestao(
        sugestao.linhaId,
        companyId,
        sugestao.tituloId,
        sugestao.motivo,
      );
    }

    return {
      importacao,
      importadas: linhas.length,
      duplicadas,
      baixados,
      sugestoes,
      erros,
    };
  },

  async listarImportacoes(user, filters = {}) {
    return ConciliacaoRepository.listarImportacoes({
      companyId: user.company_id || null,
      limit: filters.limit,
    });
  },

  async listarLinhas(user, filters = {}) {
    const status = filters.status
      ? String(filters.status).toUpperCase()
      : null;
    if (
      status &&
      !["PENDENTE", "SUGERIDO", "CASADO", "IGNORADO"].includes(status)
    ) {
      throw erro("status inválido.", 400);
    }
    return ConciliacaoRepository.listarLinhas({
      companyId: user.company_id || null,
      status,
      importId: filters.import_id || filters.importId || null,
      limit: filters.limit,
    });
  },

  /**
   * Confirma o casamento de uma linha com um título (manual ou sobre a
   * sugestão): dá baixa no título (recebimento se RECEITA, pagamento se
   * DESPESA — origem "conciliacao") e marca a linha como CASADO.
   * A baixa é idempotente no repositório; se o título já estiver PAGO
   * por outro caminho, a confirmação é recusada (409) em vez de casar
   * uma linha com um título já baixado.
   */
  async confirmarCasamento(user, linhaId, { financial_record_id = null } = {}) {
    const companyId = user.company_id || null;
    const linha = await ConciliacaoRepository.buscarLinha(linhaId, companyId);
    if (!linha) throw erro("Linha OFX não encontrada.", 404);
    if (linha.status === "CASADO") {
      throw erro("Linha já conciliada.", 409);
    }
    if (linha.status === "IGNORADO") {
      throw erro("Linha ignorada: reabra antes de confirmar.", 409);
    }

    const tituloId =
      Number(financial_record_id) ||
      Number(linha.sugestao_financial_record_id) ||
      null;
    if (!tituloId) {
      throw erro("Informe o título a casar com a linha.", 400);
    }

    const titulo = await FinanceiroRepository.find(tituloId, companyId);
    if (!titulo) throw erro("Título não encontrado.", 404);
    if (String(titulo.status || "").toUpperCase() === "CANCELADO") {
      throw erro("Título cancelado não pode ser conciliado.", 409);
    }
    if (String(titulo.status || "").toUpperCase() === "PAGO") {
      throw erro("Título já baixado.", 409);
    }

    const tituloBaixado = await FinanceiroService.markPaid(user, tituloId, {
      origem: "conciliacao",
    });
    const casada = await ConciliacaoRepository.marcarCasada(
      linhaId,
      companyId,
      tituloId,
    );
    return { linha: casada || linha, titulo: tituloBaixado };
  },

  /** Rejeita o casamento: a linha vira IGNORADO e sai da fila. */
  async rejeitarCasamento(user, linhaId, { observacao = null } = {}) {
    const companyId = user.company_id || null;
    const linha = await ConciliacaoRepository.buscarLinha(linhaId, companyId);
    if (!linha) throw erro("Linha OFX não encontrada.", 404);
    if (linha.status === "CASADO") {
      throw erro("Linha já conciliada não pode ser ignorada.", 409);
    }
    const ignorada = await ConciliacaoRepository.marcarIgnorada(
      linhaId,
      companyId,
      observacao,
    );
    return ignorada || linha;
  },

  /** Volta uma linha IGNORADA (ou SUGERIDO) para PENDENTE. */
  async reabrirLinha(user, linhaId) {
    const companyId = user.company_id || null;
    const linha = await ConciliacaoRepository.buscarLinha(linhaId, companyId);
    if (!linha) throw erro("Linha OFX não encontrada.", 404);
    if (linha.status === "CASADO") {
      throw erro("Linha já conciliada não pode ser reaberta.", 409);
    }
    const reaberta = await ConciliacaoRepository.reabrir(linhaId, companyId);
    return reaberta || linha;
  },
};

module.exports = ConciliacaoService;
