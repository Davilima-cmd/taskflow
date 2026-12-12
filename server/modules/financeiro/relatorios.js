const FinanceiroRepository = require("./repository");

/**
 * Relatórios financeiros (Passo 5): caixa, inadimplência e faturamento.
 *
 * Os `build*` são funções puras (sem banco) — recebem as linhas já
 * buscadas e devolvem o relatório — então os testes cobrem a soma sem
 * precisar de SQL Server. As funções de serviço só buscam e validam o
 * período.
 *
 * Fonte dos valores:
 * - caixa: o dinheiro que de fato entrou/saiu — `recebimentos` e
 *   `pagamentos` (a baixa registrada). Título PAGO sem linha de baixa
 *   (legado, anterior ao lote 1) não aparece aqui: a limitação está
 *   documentada no relatório do Passo 5.
 * - inadimplência: títulos RECEITA com status ATRASADO, ou PENDENTE com
 *   vencimento anterior à data de referência.
 * - faturamento: títulos RECEITA não cancelados, agrupados pelo mês do
 *   vencimento; recebido = PAGO, a receber = PENDENTE + ATRASADO.
 */

function erro(message, statusCode) {
  return Object.assign(new Error(message), { statusCode });
}

function parseDataParam(value, nome) {
  if (value === undefined || value === null || value === "") return null;
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) {
    throw erro(`Data inválida em "${nome}".`, 400);
  }
  return date;
}

function inicioDia(date) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

function fimDia(date) {
  return new Date(inicioDia(date).getTime() + 86400000 - 1);
}

function diaISO(date) {
  const d = date instanceof Date ? date : new Date(date);
  return d.toISOString().slice(0, 10);
}

function mesISO(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "sem-data";
  return d.toISOString().slice(0, 7);
}

function somar(rows, campo = "valor") {
  return rows.reduce((acc, row) => acc + Number(row[campo] || 0), 0);
}

function buildRelatorioCaixa({ recebimentos = [], pagamentos = [], titulos = [], from = null, to = null } = {}) {
  const inicio = from ? inicioDia(new Date(from)) : null;
  const fim = to ? fimDia(new Date(to)) : null;
  const dentro = (date) => {
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return false;
    if (inicio && d < inicio) return false;
    if (fim && d > fim) return false;
    return true;
  };

  const descricaoDe = new Map(
    (titulos || []).map((t) => [Number(t.id), t.description || `Título #${t.id}`]),
  );

  const movimentos = [];
  for (const r of recebimentos) {
    if (!dentro(r.recebido_em)) continue;
    movimentos.push({
      data: r.recebido_em,
      tipo: "entrada",
      valor: Number(r.valor || 0),
      descricao: descricaoDe.get(Number(r.financial_record_id)) || `Título #${r.financial_record_id}`,
      titulo_id: r.financial_record_id,
      forma_pagamento: r.forma_pagamento || null,
      origem: r.origem || null,
    });
  }
  for (const p of pagamentos) {
    if (!dentro(p.pago_em)) continue;
    movimentos.push({
      data: p.pago_em,
      tipo: "saida",
      valor: Number(p.valor || 0),
      descricao: descricaoDe.get(Number(p.financial_record_id)) || `Título #${p.financial_record_id}`,
      titulo_id: p.financial_record_id,
      forma_pagamento: p.forma_pagamento || null,
      origem: p.origem || null,
    });
  }
  movimentos.sort((a, b) => new Date(a.data) - new Date(b.data));

  const entradas = somar(movimentos.filter((m) => m.tipo === "entrada"));
  const saidas = somar(movimentos.filter((m) => m.tipo === "saida"));

  const porDiaMap = new Map();
  for (const m of movimentos) {
    const dia = diaISO(m.data);
    const atual = porDiaMap.get(dia) || { data: dia, entradas: 0, saidas: 0, saldo: 0 };
    if (m.tipo === "entrada") atual.entradas += m.valor;
    else atual.saidas += m.valor;
    atual.saldo = atual.entradas - atual.saidas;
    porDiaMap.set(dia, atual);
  }

  return {
    periodo: {
      from: inicio ? diaISO(inicio) : null,
      to: fim ? diaISO(fim) : null,
    },
    entradas,
    saidas,
    saldo: entradas - saidas,
    movimentos,
    porDia: [...porDiaMap.values()].sort((a, b) => (a.data < b.data ? -1 : 1)),
  };
}

function faixaAtraso(dias) {
  if (dias === null || dias === undefined) return "sem-vencimento";
  if (dias <= 30) return "1-30";
  if (dias <= 60) return "31-60";
  if (dias <= 90) return "61-90";
  return "90+";
}

function buildRelatorioInadimplencia({ titulos = [], referencia = new Date() } = {}) {
  const ref = inicioDia(new Date(referencia));
  const vencidos = [];
  for (const titulo of titulos) {
    if (String(titulo.type || "").toUpperCase() !== "RECEITA") continue;
    const status = String(titulo.status || "").toUpperCase();
    const vencimento = titulo.due_date ? inicioDia(new Date(titulo.due_date)) : null;
    const vencidoPorData =
      status === "PENDENTE" && vencimento && vencimento < ref;
    if (status !== "ATRASADO" && !vencidoPorData) continue;
    const dias = vencimento
      ? Math.floor((ref.getTime() - vencimento.getTime()) / 86400000)
      : null;
    vencidos.push({
      id: titulo.id,
      description: titulo.description || `Título #${titulo.id}`,
      amount: Number(titulo.amount || 0),
      due_date: titulo.due_date || null,
      status,
      dias_atraso: dias,
      faixa: faixaAtraso(dias),
    });
  }
  vencidos.sort((a, b) => (b.dias_atraso ?? -1) - (a.dias_atraso ?? -1));

  const faixas = {};
  for (const faixa of ["1-30", "31-60", "61-90", "90+", "sem-vencimento"]) {
    faixas[faixa] = { titulos: 0, valor: 0 };
  }
  for (const titulo of vencidos) {
    faixas[titulo.faixa].titulos += 1;
    faixas[titulo.faixa].valor += titulo.amount;
  }

  return {
    referencia: diaISO(ref),
    totalTitulos: vencidos.length,
    totalValor: somar(vencidos, "amount"),
    faixas,
    titulos: vencidos,
  };
}

function buildRelatorioFaturamento({ titulos = [], from = null, to = null } = {}) {
  const inicio = from ? inicioDia(new Date(from)) : null;
  const fim = to ? fimDia(new Date(to)) : null;
  const mesesMap = new Map();
  let totalPrevisto = 0;
  let totalRecebido = 0;
  let totalAReceber = 0;

  for (const titulo of titulos) {
    if (String(titulo.type || "").toUpperCase() !== "RECEITA") continue;
    if (String(titulo.status || "").toUpperCase() === "CANCELADO") continue;
    const vencimento = titulo.due_date ? new Date(titulo.due_date) : null;
    if (inicio && (!vencimento || vencimento < inicio)) continue;
    if (fim && (!vencimento || vencimento > fim)) continue;

    const mes = mesISO(vencimento);
    const atual = mesesMap.get(mes) || {
      mes,
      previsto: 0,
      recebido: 0,
      aReceber: 0,
      titulos: 0,
    };
    const valor = Number(titulo.amount || 0);
    atual.previsto += valor;
    atual.titulos += 1;
    const status = String(titulo.status || "").toUpperCase();
    if (status === "PAGO") atual.recebido += valor;
    else if (status === "PENDENTE" || status === "ATRASADO") {
      atual.aReceber += valor;
    }
    mesesMap.set(mes, atual);
    totalPrevisto += valor;
    if (status === "PAGO") totalRecebido += valor;
    else if (status === "PENDENTE" || status === "ATRASADO") {
      totalAReceber += valor;
    }
  }

  const meses = [...mesesMap.values()].sort((a, b) =>
    a.mes < b.mes ? -1 : a.mes > b.mes ? 1 : 0,
  );
  return {
    periodo: {
      from: inicio ? diaISO(inicio) : null,
      to: fim ? diaISO(fim) : null,
    },
    totalPrevisto,
    totalRecebido,
    totalAReceber,
    meses,
  };
}

const RelatoriosService = {
  async relatorioCaixa(user, filters = {}) {
    const companyId = user.company_id || null;
    const from = parseDataParam(filters.from, "from");
    const to = parseDataParam(filters.to, "to");
    if (from && to && from > to) {
      throw erro("O período inicial não pode ser depois do final.", 400);
    }
    const [recebimentos, pagamentos, titulos] = await Promise.all([
      FinanceiroRepository.listRecebimentos({ companyId, from, to: to ? fimDia(to) : null }),
      FinanceiroRepository.listPagamentos({ companyId, from, to: to ? fimDia(to) : null }),
      FinanceiroRepository.list({ companyId, kind: null, limit: 2000 }),
    ]);
    return buildRelatorioCaixa({ recebimentos, pagamentos, titulos, from, to });
  },

  async relatorioInadimplencia(user, filters = {}) {
    const companyId = user.company_id || null;
    const referencia = parseDataParam(filters.ate, "ate") || new Date();
    const titulos = await FinanceiroRepository.list({
      companyId,
      kind: "RECEITA",
      limit: 2000,
    });
    return buildRelatorioInadimplencia({ titulos, referencia });
  },

  async relatorioFaturamento(user, filters = {}) {
    const companyId = user.company_id || null;
    const from = parseDataParam(filters.from, "from");
    const to = parseDataParam(filters.to, "to");
    if (from && to && from > to) {
      throw erro("O período inicial não pode ser depois do final.", 400);
    }
    const titulos = await FinanceiroRepository.list({
      companyId,
      kind: "RECEITA",
      limit: 2000,
      from,
      to: to ? fimDia(to) : null,
    });
    return buildRelatorioFaturamento({ titulos, from, to });
  },
};

module.exports = {
  ...RelatoriosService,
  buildRelatorioCaixa,
  buildRelatorioInadimplencia,
  buildRelatorioFaturamento,
};
