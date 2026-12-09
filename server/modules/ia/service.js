const IaRepository = require("./repository");
const { requireTenantScope } = require("../../utils/tenant");
const {
  detectIntent,
  defaultDaysFor,
  parsePeriod,
  formatCurrency,
  formatNumber,
  buildPurchaseSuggestionFrom,
  round2,
  toNumber,
} = require("./domain");

const RESSALVA_CUSTO =
  "O custo considerado é o preço de custo ATUAL do produto (products.preco_custo). O ERP ainda não mantém histórico de custo, portanto a comparação entre períodos é gerencial/aproximada, não contábil.";
const RESSALVA_RECEITA =
  "A receita é apurada pelos itens efetivamente lançados nos pedidos (order_items), não pela tabela de preços vigente.";
const RESSALVA_PRAZO =
  "A quantidade sugerida considera um prazo de reposição padrão de 15 dias (parametrizável via ?prazo_reposicao_dias=).";

/**
 * Compara margem por produto entre a janela atual e a anterior.
 * Função pura: recebe as linhas cruas das duas janelas.
 */
function buildMarginComparison(atual = {}, anterior = {}) {
  const previous = new Map(
    (anterior.itens || []).map((row) => [String(row.id), row]),
  );

  const itens = (atual.itens || []).map((row) => {
    const quantidade = toNumber(row.quantidade);
    const receita = round2(toNumber(row.receita));
    const custoUnitario = toNumber(row.preco_custo);
    const custo = round2(custoUnitario * quantidade);
    const lucro = round2(receita - custo);
    const margemPercentual = receita > 0 ? round2((lucro / receita) * 100) : null;

    const before = previous.get(String(row.id));
    const quantidadeAnterior = before ? toNumber(before.quantidade) : 0;
    const receitaAnterior = before ? round2(toNumber(before.receita)) : 0;
    const lucroAnterior = round2(
      receitaAnterior - toNumber(before && before.preco_custo) * quantidadeAnterior,
    );
    const margemAnteriorPercentual =
      receitaAnterior > 0
        ? round2((lucroAnterior / receitaAnterior) * 100)
        : null;

    return {
      produto_id: row.id,
      nome: row.name,
      quantidade,
      receita,
      custo,
      lucro,
      margem_percentual: margemPercentual,
      quantidade_anterior: quantidadeAnterior,
      receita_anterior: receitaAnterior,
      lucro_anterior: lucroAnterior,
      margem_anterior_percentual: margemAnteriorPercentual,
      variacao_margem_pp:
        margemPercentual !== null && margemAnteriorPercentual !== null
          ? round2(margemPercentual - margemAnteriorPercentual)
          : null,
      variacao_lucro: round2(lucro - lucroAnterior),
    };
  });

  const somar = (rows) =>
    rows.reduce(
      (acc, item) => ({
        receita: round2(acc.receita + item.receita),
        custo: round2(acc.custo + item.custo),
        lucro: round2(acc.lucro + item.lucro),
      }),
      { receita: 0, custo: 0, lucro: 0 },
    );

  const totaisAtuais = somar(itens);
  const margemAtual =
    totaisAtuais.receita > 0
      ? round2((totaisAtuais.lucro / totaisAtuais.receita) * 100)
      : null;

  const anteriores = (anterior.itens || []).map((row) => {
    const quantidade = toNumber(row.quantidade);
    const receita = round2(toNumber(row.receita));
    return {
      receita,
      custo: round2(toNumber(row.preco_custo) * quantidade),
      lucro: round2(receita - toNumber(row.preco_custo) * quantidade),
      quantidade,
    };
  });
  const custoMedioAnterior = (() => {
    const totalQtd = anteriores.reduce((acc, item) => acc + item.quantidade, 0);
    const totalCusto = anteriores.reduce((acc, item) => acc + item.custo, 0);
    return totalQtd > 0 ? round2(totalCusto / totalQtd) : null;
  })();
  const custoMedioAtual = (() => {
    const totalQtd = itens.reduce((acc, item) => acc + item.quantidade, 0);
    const totalCusto = itens.reduce((acc, item) => acc + item.custo, 0);
    return totalQtd > 0 ? round2(totalCusto / totalQtd) : null;
  })();

  return {
    itens,
    totais: {
      ...totaisAtuais,
      margem_percentual: margemAtual,
      custo_medio_unitario: custoMedioAtual,
    },
    comparativo: {
      janela_atual_dias: atual.janela_dias ?? null,
      janela_anterior_dias: anterior.janela_dias ?? null,
      lucro_anterior: round2(anteriores.reduce((acc, item) => acc + item.lucro, 0)),
      receita_anterior: round2(anteriores.reduce((acc, item) => acc + item.receita, 0)),
      custo_medio_unitario_anterior: custoMedioAnterior,
      variacao_custo_medio_percentual:
        custoMedioAnterior && custoMedioAtual
          ? round2(((custoMedioAtual - custoMedioAnterior) / custoMedioAnterior) * 100)
          : null,
    },
    maiores_quedas: itens
      .filter((item) => item.variacao_margem_pp !== null && item.variacao_margem_pp < 0)
      .sort((a, b) => a.variacao_margem_pp - b.variacao_margem_pp)
      .slice(0, 5),
  };
}

const HANDLERS = {
  async contas_a_pagar(companyId, dias) {
    const raw = await IaRepository.contasPorTipo(companyId, "DESPESA", dias);
    const total = toNumber(raw.total);
    const vencido = toNumber(raw.vencido);
    const titulos = Number(raw.titulos || 0);

    return {
      periodo: { dias, de: `hoje`, ate: `hoje + ${dias} dias` },
      resposta: titulos
        ? `Você tem ${formatCurrency(total)} a pagar nos próximos ${dias} dias, em ${titulos} título(s). Desse total, ${formatCurrency(vencido)} já está vencido e ${formatCurrency(total - vencido)} ainda está dentro do prazo.`
        : `Não há contas a pagar em aberto com vencimento nos próximos ${dias} dias para a sua empresa.`,
      dados: {
        total,
        vencido,
        a_vencer: round2(total - vencido),
        titulos,
        itens: raw.itens || [],
      },
      calculo:
        "SOMA(amount) em financial_records WHERE type='DESPESA' AND status IN ('PENDENTE','ATRASADO') AND paid_at IS NULL AND due_date <= hoje + N dias",
      ressalvas: [
        "Considera apenas títulos com data de vencimento preenchida.",
        "Títulos sem vencimento cadastrado não entram neste total.",
      ],
      fontes: ["financial_records"],
    };
  },

  async contas_a_receber(companyId, dias) {
    const raw = await IaRepository.contasPorTipo(companyId, "RECEITA", dias);
    const total = toNumber(raw.total);
    const vencido = toNumber(raw.vencido);
    const titulos = Number(raw.titulos || 0);

    return {
      periodo: { dias, de: "hoje", ate: `hoje + ${dias} dias` },
      resposta: titulos
        ? `Você tem ${formatCurrency(total)} a receber nos próximos ${dias} dias, em ${titulos} título(s); ${formatCurrency(vencido)} está vencido (inadimplência em aberto).`
        : `Não há contas a receber em aberto com vencimento nos próximos ${dias} dias.`,
      dados: {
        total,
        vencido,
        a_vencer: round2(total - vencido),
        titulos,
        itens: raw.itens || [],
      },
      calculo:
        "SOMA(amount) em financial_records WHERE type='RECEITA' AND status IN ('PENDENTE','ATRASADO') AND paid_at IS NULL AND due_date <= hoje + N dias",
      ressalvas: ["Considera apenas títulos com data de vencimento preenchida."],
      fontes: ["financial_records"],
    };
  },

  async titulos_vencidos(companyId) {
    const itens = await IaRepository.titulosVencidos(companyId);
    const pagar = itens.filter((item) => item.type === "DESPESA");
    const receber = itens.filter((item) => item.type === "RECEITA");
    const totalPagar = round2(pagar.reduce((acc, item) => acc + toNumber(item.amount), 0));
    const totalReceber = round2(receber.reduce((acc, item) => acc + toNumber(item.amount), 0));

    return {
      periodo: { dias: 0, de: "início", ate: "hoje (vencidos)" },
      resposta: itens.length
        ? `Existem ${itens.length} título(s) vencido(s): ${formatCurrency(totalPagar)} a pagar e ${formatCurrency(totalReceber)} a receber. O saldo vencido é ${formatCurrency(totalReceber - totalPagar)}.`
        : "Não há títulos vencidos em aberto na sua empresa.",
      dados: {
        total_vencido_pagar: totalPagar,
        total_vencido_receber: totalReceber,
        saldo_vencido: round2(totalReceber - totalPagar),
        titulos: itens.length,
        itens,
      },
      calculo:
        "Títulos com due_date < hoje, paid_at IS NULL e status PENDENTE/ATRASADO, agrupados por type (RECEITA/DESPESA)",
      ressalvas: ["Exibidos no máximo os 50 títulos mais antigos."],
      fontes: ["financial_records"],
    };
  },

  async produtos_acabando(companyId) {
    const itens = await IaRepository.estoqueAbaixoMinimo(companyId);
    const zerados = itens.filter((item) => toNumber(item.disponivel) <= 0);
    const nomes = itens.slice(0, 5).map((item) => item.name);

    return {
      periodo: { dias: 0, de: "agora", ate: "agora" },
      resposta: itens.length
        ? `${itens.length} produto(s) estão abaixo do estoque mínimo (${zerados.length} sem saldo disponível). Prioridade: ${nomes.join(", ")}${itens.length > nomes.length ? ", ..." : ""}.`
        : "Nenhum produto está abaixo do estoque mínimo cadastrado.",
      dados: {
        total: itens.length,
        sem_saldo: zerados.length,
        itens,
      },
      calculo:
        "disponível = quantity - reserved_quantity (saldos_estoque) comparado com products.estoque_minimo",
      ressalvas: [
        "Produtos sem estoque mínimo cadastrado não aparecem nesta lista.",
        "Produtos sem depósito/entrada lançados aparecem com disponível 0.",
      ],
      fontes: ["products", "saldos_estoque"],
    };
  },
  async sugestao_compra(companyId, dias, options = {}) {
    const consumo = await IaRepository.consumoParaCompra(companyId, dias);
    const sugestoes = buildPurchaseSuggestionFrom(consumo, {
      prazo_reposicao_dias: options.prazo_reposicao_dias,
    });
    const custoTotal = round2(
      sugestoes.reduce((acc, item) => acc + item.custo_estimado, 0),
    );
    const prioridade = sugestoes.slice(0, 5).map(
      (item) => `${item.nome} (${formatNumber(item.quantidade_sugerida)} un.)`,
    );

    return {
      periodo: { dias, de: `hoje - ${dias} dias (consumo)`, ate: "hoje" },
      resposta: sugestoes.length
        ? `Sugestão de compra para reposição: ${sugestoes.length} item(ns), custo estimado ${formatCurrency(custoTotal)}. Prioridades: ${prioridade.join(", ")}.`
        : `Nenhuma compra é necessária para os próximos dias: consumo e estoque mínimo estão cobertos (base: consumo dos últimos ${dias} dias).`,
      dados: {
        total_itens: sugestoes.length,
        custo_total_estimado: custoTotal,
        itens: sugestoes,
      },
      calculo:
        "consumo_medio_diario = (soma de order_items.quantity no período) / dias; necessidade = max(0, mínimo - disponível) + consumo_medio_diario * prazo de reposição",
      ressalvas: [
        RESSALVA_PRAZO,
        RESSALVA_RECEITA,
        "Não considera pedidos de compra já em andamento nem estoque em trânsito (ainda não registrados no ERP).",
      ],
      fontes: ["products", "saldos_estoque", "order_items", "tasks"],
    };
  },

  async vendas_periodo(companyId, dias) {
    const raw = await IaRepository.vendasPeriodo(companyId, dias);
    const pedidos = Number(raw.pedidos || 0);
    const faturamento = round2(toNumber(raw.faturamento));
    const ticket = round2(toNumber(raw.ticket_medio));

    return {
      periodo: { dias, de: `hoje - ${dias} dias`, ate: "hoje" },
      resposta: pedidos
        ? `Nos últimos ${dias} dias foram ${pedidos} pedido(s), faturamento de ${formatCurrency(faturamento)} e ticket médio de ${formatCurrency(ticket)}.`
        : `Não há pedidos registrados nos últimos ${dias} dias.`,
      dados: { pedidos, faturamento, ticket_medio: ticket },
      calculo: "COUNT e SUM(valor_total) em tasks WHERE created_at >= hoje - N dias",
      ressalvas: [
        "Considera todos os pedidos registrados (internos, PDV e autoatendimento), sem filtrar status.",
      ],
      fontes: ["tasks"],
    };
  },

  async margem(companyId, dias) {
    const [atual, anterior] = await Promise.all([
      IaRepository.margemPorProduto(companyId, dias, 0),
      IaRepository.margemPorProduto(companyId, dias, dias),
    ]);
    const analise = buildMarginComparison(atual, anterior);
    const margem = analise.totais.margem_percentual;
    const variacaoCusto = analise.comparativo.variacao_custo_medio_percentual;
    const quedas = analise.maiores_quedas.slice(0, 3).map((item) => item.nome);

    return {
      periodo: {
        dias,
        de: `hoje - ${dias} dias`,
        ate: "hoje",
        comparado_com: `os ${dias} dias anteriores`,
      },
      resposta: analise.itens.length
        ? `Nos últimos ${dias} dias a margem bruta foi ${margem === null ? "não calculável" : `${formatNumber(margem)}%`} sobre ${formatCurrency(analise.totais.receita)} de receita (lucro bruto ${formatCurrency(analise.totais.lucro)}). ` +
          (variacaoCusto === null
            ? "Não há base suficiente no período anterior para comparar a variação de custo."
            : `O custo médio unitário variou ${formatNumber(variacaoCusto)}% em relação ao período anterior.`) +
          (quedas.length ? ` Produtos com maior queda de margem: ${quedas.join(", ")}.` : "")
        : `Não há itens de pedido registrados nos últimos ${dias} dias, portanto a margem não pode ser calculada.`,
      dados: analise,
      calculo:
        "receita = SUM(order_items.price * quantity); custo = products.preco_custo * quantidade vendida; margem% = (receita - custo) / receita * 100",
      ressalvas: [RESSALVA_CUSTO, RESSALVA_RECEITA],
      fontes: ["order_items", "tasks", "products"],
    };
  },
};

const SUPPORTED_QUESTIONS = [
  "Quanto tenho a pagar nos próximos 30 dias?",
  "Quanto tenho a receber nos próximos 15 dias?",
  "Quais títulos estão vencidos?",
  "Quais produtos estão acabando?",
  "O que devo comprar esta semana?",
  "Quanto vendi nos últimos 30 dias?",
  "Por que minha margem caiu?",
];

const IaService = {
  async answer(user, question, options = {}) {
    const companyId = requireTenantScope(
      user,
      options.company_id,
      "consultar a IA gerencial",
    );
    const text = String(question || "").trim();
    if (!text) {
      throw Object.assign(
        new Error("Informe a pergunta para a IA gerencial."),
        { statusCode: 400 },
      );
    }

    const { intent, matched } = detectIntent(text);
    if (intent === "desconhecida" || !HANDLERS[intent]) {
      return this.help(text);
    }

    const dias = parsePeriod(text, defaultDaysFor(intent));
    const payload = await HANDLERS[intent](companyId, dias, options);

    return {
      pergunta: text,
      intencao: intent,
      palavras_chave: matched,
      periodo: payload.periodo || { dias },
      resposta: payload.resposta,
      dados: payload.dados,
      calculo: payload.calculo,
      ressalvas: payload.ressalvas || [],
      fontes: payload.fontes || [],
      gerado_em: new Date().toISOString(),
      metodologia:
        "Resposta gerada exclusivamente a partir de consultas ao banco do seu ERP (company_id da sua empresa). Nenhum valor é estimado ou inventado; quando o dado não existe, a IA informa a limitação.",
    };
  },

  /** Quando a pergunta não tem handler, a IA devolve as perguntas suportadas. */
  help(question = "") {
    return {
      pergunta: question,
      intencao: "desconhecida",
      resposta:
        "Não consegui identificar a pergunta nos indicadores disponíveis. Posso responder, com dados reais do seu ERP: " +
        SUPPORTED_QUESTIONS.join(" | "),
      dados: null,
      calculo: null,
      ressalvas: [
        "Não respondo sobre assuntos fora dos dados do ERP (para não inventar informação).",
        "Perguntas sobre custo histórico, previsão estatística e cenários 'e se' ainda não têm dados suficientes no sistema.",
      ],
      fontes: [],
      gerado_em: new Date().toISOString(),
      perguntas_suportadas: SUPPORTED_QUESTIONS,
    };
  },

  /**
   * Dados determinísticos do piloto de IA (passo 8): produtos acabando +
   * sugestão de compra. Não chama nenhum modelo — é a base que o piloto
   * (`./piloto.js`) usa com ou sem Groq. Reaproveita os handlers do Q&A
   * (`produtos_acabando` e `sugestao_compra`, que usam
   * `buildPurchaseSuggestion` do estoque).
   */
  async dadosAlertaCompra(user, options = {}) {
    const companyId = requireTenantScope(
      user,
      options.company_id,
      "consultar o alerta de compra",
    );
    const dias = Math.max(1, Number(options.dias || options.janela_dias || 30));
    const [produtos_acabando, sugestao_compra] = await Promise.all([
      HANDLERS.produtos_acabando(companyId),
      HANDLERS.sugestao_compra(companyId, dias, options),
    ]);
    return { produtos_acabando, sugestao_compra, periodo: { dias } };
  },
};

module.exports = {
  ...IaService,
  buildMarginComparison,
  SUPPORTED_QUESTIONS,
  RESSALVA_CUSTO,
  RESSALVA_RECEITA,
  RESSALVA_PRAZO,
  formatCurrency,
  formatNumber,
  detectIntent,
  parsePeriod,
};



