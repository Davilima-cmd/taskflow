/**
 * Testes de fluxo — relatórios financeiros (Passo 5).
 *
 * Cobre os builders puros de `server/modules/financeiro/relatorios.js`
 * (soma de caixa, faixas de inadimplência, faturamento mensal) e as
 * funções de serviço com o repositório em memória. Sem banco.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { describe, beforeEach, afterEach } = require("node:test");
const {
  buildRelatorioCaixa,
  buildRelatorioInadimplencia,
  buildRelatorioFaturamento,
  relatorioCaixa,
  relatorioInadimplencia,
  relatorioFaturamento,
} = require("../server/modules/financeiro/relatorios");
const FinanceiroRepository = require("../server/modules/financeiro/repository");
const { patchAll } = require("./fluxo-fakes");

const user = { id: 7, company_id: 1 };

test("buildRelatorioCaixa soma entradas, saídas, saldo e agrupa por dia", () => {
  const relatorio = buildRelatorioCaixa({
    recebimentos: [
      { financial_record_id: 1, valor: 250, recebido_em: new Date("2026-12-03T10:00:00Z"), forma_pagamento: "PIX", origem: "conciliacao" },
      { financial_record_id: 2, valor: 100, recebido_em: new Date("2026-12-03T15:00:00Z"), forma_pagamento: "Dinheiro", origem: "manual" },
      { financial_record_id: 3, valor: 50, recebido_em: new Date("2026-11-20T10:00:00Z"), forma_pagamento: "PIX", origem: "manual" },
    ],
    pagamentos: [
      { financial_record_id: 9, valor: 89.9, pago_em: new Date("2026-12-05T09:00:00Z"), forma_pagamento: "Boleto", origem: "conciliacao" },
    ],
    titulos: [
      { id: 1, description: "Pedido #10 - Ana" },
      { id: 9, description: "Boleto fornecedor" },
    ],
    from: "2026-12-01",
    to: "2026-12-31",
  });

  // O recebimento de novembro fica fora do período.
  assert.equal(relatorio.entradas, 350);
  assert.equal(relatorio.saidas, 89.9);
  assert.equal(relatorio.saldo, 260.1);
  assert.equal(relatorio.movimentos.length, 3);
  assert.equal(relatorio.movimentos[0].descricao, "Pedido #10 - Ana");
  assert.equal(relatorio.movimentos[0].tipo, "entrada");
  assert.deepEqual(relatorio.porDia, [
    { data: "2026-12-03", entradas: 350, saidas: 0, saldo: 350 },
    { data: "2026-12-05", entradas: 0, saidas: 89.9, saldo: -89.9 },
  ]);
});

test("buildRelatorioCaixa sem movimentos zera tudo e aceita período aberto", () => {
  const relatorio = buildRelatorioCaixa({ recebimentos: [], pagamentos: [] });
  assert.equal(relatorio.entradas, 0);
  assert.equal(relatorio.saidas, 0);
  assert.equal(relatorio.saldo, 0);
  assert.deepEqual(relatorio.movimentos, []);
  assert.deepEqual(relatorio.porDia, []);
  assert.equal(relatorio.periodo.from, null);
  assert.equal(relatorio.periodo.to, null);
});

test("buildRelatorioInadimplencia classifica por faixas e ordena pelo atraso", () => {
  const relatorio = buildRelatorioInadimplencia({
    referencia: new Date("2026-12-09T00:00:00Z"),
    titulos: [
      { id: 1, type: "RECEITA", amount: 100, status: "PENDENTE", due_date: "2026-12-01", description: "A" },
      { id: 2, type: "RECEITA", amount: 200, status: "ATRASADO", due_date: "2026-10-01", description: "B" },
      { id: 3, type: "RECEITA", amount: 300, status: "PENDENTE", due_date: "2026-12-20", description: "C" },
      { id: 4, type: "RECEITA", amount: 400, status: "PAGO", due_date: "2026-10-01", description: "D" },
      { id: 5, type: "DESPESA", amount: 500, status: "ATRASADO", due_date: "2026-10-01", description: "E" },
      { id: 6, type: "RECEITA", amount: 600, status: "CANCELADO", due_date: "2026-10-01", description: "F" },
      { id: 7, type: "RECEITA", amount: 70, status: "ATRASADO", due_date: null, description: "G" },
    ],
  });

  // Só 1 (8 dias), 2 (69 dias) e 7 (sem vencimento) entram: pago,
  // cancelado, despesa e pendente no prazo ficam fora.
  assert.equal(relatorio.totalTitulos, 3);
  assert.equal(relatorio.totalValor, 370);
  assert.equal(relatorio.titulos[0].id, 2);
  assert.equal(relatorio.titulos[0].dias_atraso, 69);
  assert.equal(relatorio.titulos[0].faixa, "61-90");
  assert.equal(relatorio.titulos[1].id, 1);
  assert.equal(relatorio.titulos[1].faixa, "1-30");
  assert.equal(relatorio.titulos[2].id, 7);
  assert.equal(relatorio.titulos[2].dias_atraso, null);
  assert.equal(relatorio.titulos[2].faixa, "sem-vencimento");
  assert.deepEqual(relatorio.faixas["1-30"], { titulos: 1, valor: 100 });
  assert.deepEqual(relatorio.faixas["61-90"], { titulos: 1, valor: 200 });
  assert.deepEqual(relatorio.faixas["sem-vencimento"], { titulos: 1, valor: 70 });
  assert.deepEqual(relatorio.faixas["90+"], { titulos: 0, valor: 0 });
});

test("buildRelatorioFaturamento agrupa por mês e separa recebido de a receber", () => {
  const relatorio = buildRelatorioFaturamento({
    titulos: [
      { id: 1, type: "RECEITA", amount: 250, status: "PAGO", due_date: "2026-12-03" },
      { id: 2, type: "RECEITA", amount: 100, status: "PENDENTE", due_date: "2026-12-10" },
      { id: 3, type: "RECEITA", amount: 80, status: "ATRASADO", due_date: "2026-11-20" },
      { id: 4, type: "RECEITA", amount: 999, status: "CANCELADO", due_date: "2026-12-05" },
      { id: 5, type: "DESPESA", amount: 500, status: "PAGO", due_date: "2026-12-05" },
      { id: 6, type: "RECEITA", amount: 40, status: "PAGO", due_date: "2026-11-25" },
    ],
  });

  assert.equal(relatorio.totalPrevisto, 470);
  assert.equal(relatorio.totalRecebido, 290);
  assert.equal(relatorio.totalAReceber, 180);
  assert.equal(relatorio.meses.length, 2);
  assert.deepEqual(relatorio.meses[0], {
    mes: "2026-11",
    previsto: 120,
    recebido: 40,
    aReceber: 80,
    titulos: 2,
  });
  assert.deepEqual(relatorio.meses[1], {
    mes: "2026-12",
    previsto: 350,
    recebido: 250,
    aReceber: 100,
    titulos: 2,
  });
});

test("buildRelatorioFaturamento respeita o período pelo vencimento", () => {
  const relatorio = buildRelatorioFaturamento({
    from: "2026-12-01",
    to: "2026-12-31",
    titulos: [
      { id: 1, type: "RECEITA", amount: 250, status: "PAGO", due_date: "2026-12-03" },
      { id: 2, type: "RECEITA", amount: 80, status: "PENDENTE", due_date: "2026-11-20" },
    ],
  });
  assert.equal(relatorio.totalPrevisto, 250);
  assert.equal(relatorio.meses.length, 1);
});

describe("RelatoriosService busca no repositório e valida o período", () => {
  let restores;
  let recebimentos;
  let pagamentos;
  let titulos;

  beforeEach(() => {
    recebimentos = [
      { financial_record_id: 1, valor: 250, recebido_em: new Date("2026-12-03T10:00:00Z"), origem: "manual" },
    ];
    pagamentos = [
      { financial_record_id: 9, valor: 90, pago_em: new Date("2026-12-05T09:00:00Z"), origem: "manual" },
    ];
    titulos = [
      { id: 1, type: "RECEITA", amount: 250, status: "PAGO", due_date: "2026-12-03", description: "Pedido #10" },
      { id: 9, type: "DESPESA", amount: 90, status: "PAGO", due_date: "2026-12-05", description: "Boleto" },
    ];
    restores = [
      patchAll(FinanceiroRepository, {
        listRecebimentos: async () => recebimentos.map((r) => ({ ...r })),
        listPagamentos: async () => pagamentos.map((p) => ({ ...p })),
        list: async ({ kind } = {}) => {
          const rows = titulos.filter((t) => !kind || t.type === kind);
          return rows.map((t) => ({ ...t }));
        },
      }),
    ];
  });

  afterEach(() => {
    while (restores.length) restores.pop()();
  });

  test("relatorioCaixa soma o período e rejeita período invertido e data inválida", async () => {
    const relatorio = await relatorioCaixa(user, { from: "2026-12-01", to: "2026-12-31" });
    assert.equal(relatorio.entradas, 250);
    assert.equal(relatorio.saidas, 90);
    assert.equal(relatorio.saldo, 160);

    await assert.rejects(
      () => relatorioCaixa(user, { from: "2026-12-31", to: "2026-12-01" }),
      (err) => err.statusCode === 400,
    );
    await assert.rejects(
      () => relatorioCaixa(user, { from: "não-data" }),
      (err) => err.statusCode === 400,
    );
  });

  test("relatorioInadimplencia usa a data de referência informada", async () => {
    titulos.push({
      id: 10, type: "RECEITA", amount: 70, status: "PENDENTE",
      due_date: "2026-12-08", description: "Pendente vencido",
    });
    const relatorio = await relatorioInadimplencia(user, { ate: "2026-12-09" });
    assert.equal(relatorio.totalTitulos, 1);
    assert.equal(relatorio.totalValor, 70);
    assert.equal(relatorio.referencia, "2026-12-09");
  });

  test("relatorioFaturamento soma só RECEITA no período", async () => {
    const relatorio = await relatorioFaturamento(user, { from: "2026-12-01", to: "2026-12-31" });
    assert.equal(relatorio.totalPrevisto, 250);
    assert.equal(relatorio.totalRecebido, 250);
    assert.equal(relatorio.totalAReceber, 0);
  });
});
