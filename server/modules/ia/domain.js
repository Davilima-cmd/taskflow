const { buildPurchaseSuggestion, round2, toNumber } = require("../estoque/domain");

/**
 * Domínio da IA gerencial (determinística, sobre dados reais).
 *
 * A IA NÃO responde com conhecimento próprio: ela identifica a intenção da
 * pergunta, consulta o ERP e devolve dados + cálculo + ressalvas. Quando o dado
 * necessário não existe no sistema, a resposta é explicitamente "não sei"
 * (nunca uma estimativa inventada).
 */

const INTENTS = [
  {
    intent: "contas_a_pagar",
    keywords: ["a pagar", "pagar", "pagar nos", "despesa", "despesas", "fornecedor vencendo"],
    defaultDays: 30,
  },
  {
    intent: "contas_a_receber",
    keywords: ["a receber", "receber", "recebimento", "inadimpl", "clientes devendo"],
    defaultDays: 30,
  },
  {
    intent: "titulos_vencidos",
    keywords: ["vencido", "vencidos", "atrasad", "em atraso"],
    defaultDays: 0,
  },
  {
    intent: "produtos_acabando",
    keywords: ["acabando", "abaixo do minimo", "abaixo do mínimo", "estoque baixo", "sem estoque", "acaba"],
    defaultDays: 0,
  },
  {
    intent: "sugestao_compra",
    keywords: ["devo comprar", "comprar esta semana", "sugestao de compra", "sugestão de compra", "o que comprar"],
    defaultDays: 30,
  },
  {
    intent: "vendas_periodo",
    keywords: ["vendi", "vendas", "faturamento", "receita", "ticket medio", "ticket médio", "quanto vendeu"],
    defaultDays: 30,
  },
  {
    intent: "margem",
    keywords: ["margem", "lucro", "rentabilidade", "por que caiu", "caiu"],
    defaultDays: 30,
  },
];

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function detectIntent(question) {
  const text = normalizeText(question);
  if (!text.trim()) return { intent: "desconhecida", matched: [] };

  let best = { intent: "desconhecida", matched: [], score: 0 };
  INTENTS.forEach((candidate) => {
    const matched = candidate.keywords.filter((keyword) =>
      text.includes(normalizeText(keyword)),
    );
    if (matched.length > best.score) {
      best = { intent: candidate.intent, matched, score: matched.length };
    }
  });
  return { intent: best.intent, matched: best.matched };
}

function defaultDaysFor(intent) {
  const found = INTENTS.find((item) => item.intent === intent);
  return found ? found.defaultDays : 30;
}

/** Extrai "próximos N dias" / "últimos N dias" / "N dias" da pergunta. */
function parsePeriod(question, fallbackDays = 30) {
  const text = normalizeText(question);
  const match = text.match(/(\d{1,3})\s*(dias|dia)/);
  if (match) {
    const parsed = Number.parseInt(match[1], 10);
    if (Number.isInteger(parsed) && parsed > 0) {
      return Math.min(parsed, 365);
    }
  }
  if (/(semana)/.test(text)) return 7;
  if (/(mes|mês|meses)/.test(text)) return 30;
  if (/(trimestre)/.test(text)) return 90;
  if (/(ano)/.test(text)) return 365;
  return fallbackDays;
}

function formatCurrency(value) {
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString("pt-BR", {
    maximumFractionDigits: 2,
  });
}

function buildPurchaseSuggestionFrom(consumo, options = {}) {
  return buildPurchaseSuggestion(consumo.itens, {
    janela_dias: consumo.janela_dias,
    prazo_reposicao_dias: options.prazo_reposicao_dias,
  });
}

module.exports = {
  INTENTS,
  normalizeText,
  detectIntent,
  defaultDaysFor,
  parsePeriod,
  formatCurrency,
  formatNumber,
  buildPurchaseSuggestionFrom,
  buildPurchaseSuggestion,
  round2,
  toNumber,
};
