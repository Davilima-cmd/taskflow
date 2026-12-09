/**
 * Piloto de IA — alerta diário de produtos acabando com sugestão de
 * compra (passo 8, única rotina do piloto).
 *
 * O piloto reaproveita a sugestão de compra determinística que já existe
 * (`buildPurchaseSuggestion` via `IaService.dadosAlertaCompra`) e usa a
 * Groq só para escrever o resumo em linguagem natural. Os números nunca
 * vêm do modelo: o prompt entrega os dados prontos e instrui o modelo a
 * não inventar valores.
 *
 * LIMITES EXPLÍCITOS — o piloto NÃO faz nada além de alertar e sugerir:
 * - NÃO cria pedido de compra, NÃO dá baixa e NÃO move estoque sozinho;
 * - NÃO escreve no banco: só lê os indicadores e devolve texto;
 * - a narrativa do modelo é só um resumo: a decisão (o que comprar, quando
 *   comprar) continua sendo do operador.
 *
 * MODO DEGRADADO — sem `GROQ_API_KEY`, ou com a Groq fora do ar, o piloto
 * NÃO quebra: devolve o alerta determinístico completo e avisa
 * (`ia_ativa: false` + `motivo_ia_desativada`) que a IA está desativada.
 */
const IaService = require("./service");
const groq = require("./groq");
const { formatCurrency, formatNumber } = require("./domain");

const PILOTO_ROTINA = "alerta_compra_diario";

const SYSTEM_PROMPT = [
  "Você é o assistente do ERP de uma confeitaria. Resuma o alerta diário de estoque em português, em no máximo 6 linhas.",
  "Use SOMENTE os números do JSON fornecido — nunca invente quantidades, valores ou produtos.",
  "Liste primeiro os produtos críticos (sem saldo disponível) e depois os demais, com a quantidade sugerida de compra.",
  "Não sugira criar pedidos, dar baixa ou mover estoque: você só resume o alerta para o operador decidir.",
].join(" ");

/** Monta o texto enviado ao modelo a partir do alerta determinístico. */
function buildPromptTexto(alerta) {
  const linhas = [
    `Produtos abaixo do mínimo: ${alerta.produtos_acabando.total} (${alerta.produtos_acabando.sem_saldo} sem saldo disponível).`,
    `Sugestão de compra: ${alerta.sugestao_compra.total_itens} item(ns), custo estimado ${formatCurrency(alerta.sugestao_compra.custo_total_estimado)}.`,
    "Itens (nome | disponível | mínimo | consumo médio/dia | quantidade sugerida | custo estimado):",
    ...alerta.sugestao_compra.itens.slice(0, 10).map(
      (item) =>
        `- ${item.nome} | ${formatNumber(item.disponivel)} | ${formatNumber(item.estoque_minimo)} | ${formatNumber(item.consumo_medio_diario)} | ${formatNumber(item.quantidade_sugerida)} | ${formatCurrency(item.custo_estimado)}`,
    ),
  ];
  return linhas.join("\n");
}

/**
 * Gera o alerta do dia.
 *
 * `options.groqClient` existe só para os testes injetarem um cliente
 * mockado — em produção é o cliente real (`./groq`). `options.env`
 * permite testar sem tocar em `process.env`.
 */
async function alertaCompra(user, options = {}) {
  const dados = await IaService.dadosAlertaCompra(user, options);
  const groqClient = options.groqClient || groq;
  const env = options.env || process.env;
  const modelo =
    groqClient.groqConfig
      ? groqClient.groqConfig(env).model
      : groq.GROQ_MODEL_DEFAULT;

  const base = {
    piloto: PILOTO_ROTINA,
    rotina: "Alerta diário de produtos acabando com sugestão de compra",
    gerado_em: new Date().toISOString(),
    periodo: dados.periodo,
    produtos_acabando: dados.produtos_acabando.dados,
    sugestao_compra: dados.sugestao_compra.dados,
    ressalvas: [
      ...(dados.produtos_acabando.ressalvas || []),
      ...(dados.sugestao_compra.ressalvas || []),
    ],
    // O piloto só alerta e sugere: nenhuma ação automática de escrita.
    acoes_automaticas: [],
    acoes_permitidas: ["alertar", "sugerir"],
  };

  if (!groqClient.isConfigured(env)) {
    return {
      ...base,
      ia_ativa: false,
      modelo,
      narrativa_ia: null,
      motivo_ia_desativada:
        "GROQ_API_KEY não configurada: a IA está desativada e o alerta segue " +
        "com a sugestão determinística. Crie a chave gratuita em " +
        "console.groq.com e defina GROQ_API_KEY no servidor.",
    };
  }

  try {
    const { texto, modelo: modeloUsado } = await groqClient.chatCompletion(
      { system: SYSTEM_PROMPT, user: buildPromptTexto(base) },
      { env, fetchImpl: options.fetchImpl },
    );
    return {
      ...base,
      ia_ativa: true,
      modelo: modeloUsado || modelo,
      narrativa_ia: texto,
      motivo_ia_desativada: null,
    };
  } catch (err) {
    return {
      ...base,
      ia_ativa: false,
      modelo,
      narrativa_ia: null,
      motivo_ia_desativada:
        `Groq indisponível (${err.message}): a IA está desativada e o ` +
        `alerta segue com a sugestão determinística.`,
    };
  }
}

module.exports = {
  alertaCompra,
  buildPromptTexto,
  SYSTEM_PROMPT,
  PILOTO_ROTINA,
};
