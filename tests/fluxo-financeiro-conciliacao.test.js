/**
 * Testes de fluxo — conciliação bancária, parser OFX e casamento (Passo 5).
 *
 * Cobre as funções puras de `server/modules/financeiro/ofx.js` (sem banco):
 * - `parseOfx` lê o arquivo OFX exportado pelo banco (SGML, tags sem
 *   fechamento) e devolve banco, conta, período e transações;
 * - `casarAutomaticamente` casa linha × título por valor+data e/ou
 *   identificador, só baixando sozinho o exato e o por identificador;
 * - `sugerirCasamentos` lista os prováveis para decisão manual.
 *
 * A importação com persistência e a confirmação/rejeição manual estão no
 * mesmo arquivo, mais abaixo (service com repositórios em memória).
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { describe, beforeEach, afterEach } = require("node:test");
const {
  parseOfx,
  parseOfxAmount,
  casarAutomaticamente,
  sugerirCasamentos,
} = require("../server/modules/financeiro/ofx");
const ConciliacaoService = require("../server/modules/financeiro/conciliacaoService");
const FinanceiroService = require("../server/modules/financeiro/service");
const FinanceiroRepository = require("../server/modules/financeiro/repository");
const ConciliacaoRepository = require("../server/modules/financeiro/conciliacaoRepository");
const { patchAll } = require("./fluxo-fakes");

const OFX_EXEMPLO = `OFXHEADER:100
DATA:OFXSGML
VERSION:102
SECURITY:NONE
ENCODING:USASCII
CHARSET:1252
COMPRESSION:NONE
OLDFILEUID:NONE
NEWFILEUID:NONE

<OFX>
<SIGNONMSGSRSV1>
<SONRS>
<STATUS>
<CODE>0
<SEVERITY>INFO
</STATUS>
<DTSERVER>20261209
<LANGUAGE>POR
</SONRS>
</SIGNONMSGSRSV1>
<BANKMSGSRSV1>
<STMTTRNRS>
<TRNUID>1
<STATUS>
<CODE>0
<SEVERITY>INFO
</STATUS>
<STMTRS>
<CURDEF>BRL
<BANKACCTFROM>
<BANKID>001
<ACCTID>12345-6
<ACCTTYPE>CHECKING
</BANKACCTFROM>
<BANKTRANLIST>
<DTSTART>20261201
<DTEND>20261208
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20261203
<TRNAMT>250.00
<FITID>20261203001
<NAME>PIX RECEBIDO
<MEMO>Pedido #10 - Ana
</STMTTRN>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261205
<TRNAMT>-89.90
<FITID>20261205002
<NAME>PAGAMENTO BOLETO
<MEMO>Fornecedor insumos
</STMTTRN>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261206
<TRNAMT>-120.00
<FITID>20261206003
<NAME>PIX ENVIADO
<MEMO>Aluguel
</STMTTRN>
</BANKTRANLIST>
</STMTRS>
</STMTTRNRS>
</BANKMSGSRSV1>
</OFX>
`;

function titulo(overrides = {}) {
  return {
    id: 1,
    type: "RECEITA",
    amount: 250,
    status: "PENDENTE",
    description: "Pedido #10 - Ana",
    due_date: "2026-12-03",
    reference_type: "pedido",
    reference_id: 10,
    task_id: 10,
    ...overrides,
  };
}

function linha(overrides = {}) {
  return {
    id: 1,
    tipo: "CREDIT",
    data: new Date("2026-12-03T00:00:00Z"),
    valor: 250,
    fitid: "20261203001",
    nome: "PIX RECEBIDO",
    memo: "Pedido #10 - Ana",
    ...overrides,
  };
}

test("parseOfx lê banco, conta, período e transações do arquivo", () => {
  const parsed = parseOfx(OFX_EXEMPLO);

  assert.equal(parsed.banco, "001");
  assert.equal(parsed.conta, "12345-6");
  assert.equal(parsed.dataInicio.toISOString(), "2026-12-01T00:00:00.000Z");
  assert.equal(parsed.dataFim.toISOString(), "2026-12-08T00:00:00.000Z");
  assert.equal(parsed.transacoes.length, 3);

  const [entrada, boleto, aluguel] = parsed.transacoes;
  assert.equal(entrada.tipo, "CREDIT");
  assert.equal(entrada.valor, 250);
  assert.equal(entrada.fitid, "20261203001");
  assert.equal(entrada.nome, "PIX RECEBIDO");
  assert.equal(entrada.memo, "Pedido #10 - Ana");
  assert.equal(entrada.data.toISOString(), "2026-12-03T00:00:00.000Z");

  assert.equal(boleto.tipo, "DEBIT");
  assert.equal(boleto.valor, -89.9);
  assert.equal(boleto.fitid, "20261205002");

  assert.equal(aluguel.valor, -120);
  assert.equal(aluguel.memo, "Aluguel");
});

test("parseOfx rejeita arquivo vazio e arquivo sem tag OFX", () => {
  assert.throws(() => parseOfx(""), /vazio/);
  assert.throws(() => parseOfx("   "), /vazio/);
  assert.throws(() => parseOfx("<html><body>oi</body></html>"), /OFX/);
});

test("parseOfx ignora transação sem valor e aceita OFX sem transações", () => {
  const semValor = OFX_EXEMPLO.replace(
    "<TRNAMT>-120.00",
    "<TRNAMT>abc",
  );
  assert.equal(parseOfx(semValor).transacoes.length, 2);

  const vazio = OFX_EXEMPLO.replace(
    /<STMTTRN>[\s\S]*?<\/STMTTRN>/g,
    "",
  );
  const parsed = parseOfx(vazio);
  assert.equal(parsed.transacoes.length, 0);
  assert.equal(parsed.conta, "12345-6");
});

test("parseOfxAmount aceita decimal brasileiro com ponto de milhar", () => {
  assert.equal(parseOfxAmount("1.234,56"), 1234.56);
  assert.equal(parseOfxAmount("-89,90"), -89.9);
  assert.equal(parseOfxAmount("250.00"), 250);
  assert.equal(parseOfxAmount("abc"), null);
  assert.equal(parseOfxAmount(""), null);
});

test("casarAutomaticamente casa o exato: mesmo valor e mesma data", () => {
  const casamentos = casarAutomaticamente(
    [linha()],
    [titulo()],
  );

  assert.equal(casamentos.length, 1);
  assert.equal(casamentos[0].linhaId, 1);
  assert.equal(casamentos[0].tituloId, 1);
  assert.equal(casamentos[0].confianca, "exato");
});

test("casarAutomaticamente casa por identificador mesmo com data distante", () => {
  // Recebimento por PIX compensado 13 dias depois do vencimento: o memo
  // cita o pedido #10 do título, então o casamento é automático.
  const casamentos = casarAutomaticamente(
    [linha()],
    [titulo({ due_date: "2026-11-20" })],
  );

  assert.equal(casamentos.length, 1);
  assert.equal(casamentos[0].confianca, "identificador");
});

test("casarAutomaticamente não casa por identificador fora de 30 dias", () => {
  const casamentos = casarAutomaticamente(
    [linha()],
    [titulo({ due_date: "2026-10-01" })],
  );
  assert.equal(casamentos.length, 0);
});

test("casarAutomaticamente não casa o provável: vira sugestão manual", () => {
  const linhas = [
    linha({
      id: 2,
      tipo: "DEBIT",
      data: new Date("2026-12-05T00:00:00Z"),
      valor: -89.9,
      nome: "PAGAMENTO BOLETO",
      memo: "Fornecedor insumos",
    }),
  ];
  const titulos = [
    titulo({
      id: 2,
      type: "DESPESA",
      amount: 89.9,
      due_date: "2026-12-07",
      reference_type: null,
      reference_id: null,
      task_id: null,
    }),
  ];

  assert.equal(casarAutomaticamente(linhas, titulos).length, 0);

  const sugestoes = sugerirCasamentos(linhas, titulos);
  assert.equal(sugestoes.length, 1);
  assert.equal(sugestoes[0].tituloId, 2);
  assert.equal(sugestoes[0].confianca, "provavel");
  assert.match(sugestoes[0].motivo, /2 dia/);
});

test("casarAutomaticamente recusa empate: dois títulos iguais não casam sozinhos", () => {
  const titulos = [
    titulo({ id: 1 }),
    titulo({ id: 2, description: "Pedido #11 - Bia" }),
  ];
  assert.equal(casarAutomaticamente([linha()], titulos).length, 0);

  const sugestoes = sugerirCasamentos([linha()], titulos);
  assert.equal(sugestoes.length, 1);
  assert.equal(sugestoes[0].confianca, "exato");
  assert.deepEqual(sugestoes[0].alternativas, [2]);
});

test("casarAutomaticamente respeita direção, status e centavos", () => {
  // Linha de entrada não casa com título a pagar, nem com título já
  // baixado/cancelado, nem com valor diferente em centavos.
  const titulos = [
    titulo({ id: 10, type: "DESPESA", amount: 250 }),
    titulo({ id: 11, status: "PAGO" }),
    titulo({ id: 12, status: "CANCELADO" }),
    titulo({ id: 13, amount: 250.01 }),
  ];
  assert.equal(casarAutomaticamente([linha()], titulos).length, 0);

  // Saída casa com DESPESA de mesmo valor e data.
  const saida = linha({
    id: 3,
    tipo: "DEBIT",
    data: new Date("2026-12-06T00:00:00Z"),
    valor: -120,
    nome: "PIX ENVIADO",
    memo: "Aluguel",
  });
  const casamentos = casarAutomaticamente(
    [saida],
    [titulo({ id: 20, type: "DESPESA", amount: 120, due_date: "2026-12-06" })],
  );
  assert.equal(casamentos.length, 1);
  assert.equal(casamentos[0].tituloId, 20);
});

test("sugerirCasamentos não sugere linha já casada automaticamente", () => {
  const automaticos = casarAutomaticamente([linha()], [titulo()]);
  assert.equal(automaticos.length, 1);
  assert.equal(
    sugerirCasamentos([linha()], [titulo()], automaticos).length,
    0,
  );
});

/**
 * Service com repositórios em memória (mesmo padrão de
 * fluxo-financeiro-baixa.test.js): a baixa de RECEITA passa pelo
 * recebimento e a de DESPESA pelo pagamento, ambas idempotentes.
 */
describe("ConciliacaoService importa, casa e confirma com baixa de verdade", () => {
  const user = { id: 7, company_id: 1 };
  let restores;
  let titulos;
  let recebimentos;
  let pagamentos;
  let imports;
  let linhas;
  let nextLinhaId;
  let nextImportId;

  function tituloFake(overrides = {}) {
    return {
      id: 1,
      type: "RECEITA",
      amount: 250,
      status: "PENDENTE",
      description: "Pedido #10 - Ana",
      payment_method: "PIX",
      due_date: "2026-12-03",
      reference_type: "pedido",
      reference_id: 10,
      task_id: 10,
      paid_at: null,
      company_id: 1,
      ...overrides,
    };
  }

  function baixaFake(store, tipoEsperado, erroTipo) {
    return async ({ financialRecordId, companyId, forma_pagamento = "", origem = "manual", observacao = null }) => {
      const titulo = titulos.get(Number(financialRecordId));
      if (!titulo) {
        throw Object.assign(new Error("Lançamento não encontrado."), { statusCode: 404 });
      }
      if (titulo.type !== tipoEsperado) {
        throw Object.assign(new Error(erroTipo), { statusCode: 400 });
      }
      const existente = store.find((r) => r.financial_record_id === Number(financialRecordId));
      if (existente) return { titulo: { ...titulo } };
      const registro = {
        id: store.length + 1,
        financial_record_id: Number(financialRecordId),
        company_id: companyId,
        valor: titulo.amount,
        forma_pagamento: forma_pagamento || titulo.payment_method || "",
        origem,
        observacao,
      };
      store.push(registro);
      titulo.status = "PAGO";
      titulo.paid_at = new Date();
      const chave = tipoEsperado === "RECEITA" ? "recebimento" : "pagamento";
      return { [chave]: { ...registro }, titulo: { ...titulo } };
    };
  }

  beforeEach(() => {
    titulos = new Map();
    recebimentos = [];
    pagamentos = [];
    imports = [];
    linhas = new Map();
    nextLinhaId = 1;
    nextImportId = 1;

    restores = [
      patchAll(FinanceiroRepository, {
        list: async () => [...titulos.values()].map((t) => ({ ...t })),
        find: async (id) => {
          const titulo = titulos.get(Number(id));
          return titulo ? { ...titulo } : null;
        },
        registrarRecebimento: baixaFake(recebimentos, "RECEITA", "Somente títulos a receber podem ter baixa."),
        registrarPagamento: baixaFake(pagamentos, "DESPESA", "Somente títulos a pagar podem ter baixa por aqui."),
      }),
      patchAll(ConciliacaoRepository, {
        criarImportacao: async (data) => {
          const imp = { id: nextImportId++, ...data, created_at: new Date() };
          imports.push(imp);
          return { ...imp };
        },
        inserirLinhas: async (importId, companyId, novas) => {
          const inserted = novas.map((l) => {
            const linha = {
              id: nextLinhaId++,
              ofx_import_id: importId,
              company_id: companyId,
              numero_conta: l.conta || null,
              fitid: l.fitid || null,
              tipo: l.tipo || null,
              data: l.data || null,
              valor: l.valor,
              descricao: l.nome || null,
              memo: l.memo || null,
              status: "PENDENTE",
              financial_record_id: null,
              sugestao_financial_record_id: null,
              sugestao_motivo: null,
              conciliado_em: null,
              observacao: null,
            };
            linhas.set(linha.id, linha);
            return { ...linha };
          });
          return inserted;
        },
        fitidsExistentes: async (companyId, conta, fitids) => {
          const set = new Set();
          for (const linha of linhas.values()) {
            if (linha.fitid && (fitids || []).includes(linha.fitid)) set.add(String(linha.fitid));
          }
          return set;
        },
        listarImportacoes: async () => imports.map((i) => ({ ...i })),
        listarLinhas: async ({ status = null, importId = null } = {}) => {
          let rows = [...linhas.values()];
          if (status) rows = rows.filter((l) => l.status === status);
          if (importId) rows = rows.filter((l) => Number(l.ofx_import_id) === Number(importId));
          return rows.map((l) => ({ ...l }));
        },
        buscarLinha: async (id) => {
          const linha = linhas.get(Number(id));
          return linha ? { ...linha } : null;
        },
        salvarSugestao: async (linhaId, companyId, tituloId, motivo) => {
          const linha = linhas.get(Number(linhaId));
          if (!linha || !["PENDENTE", "SUGERIDO"].includes(linha.status)) return null;
          linha.status = "SUGERIDO";
          linha.sugestao_financial_record_id = tituloId;
          linha.sugestao_motivo = motivo || null;
          return { ...linha };
        },
        marcarCasada: async (linhaId, companyId, tituloId) => {
          const linha = linhas.get(Number(linhaId));
          if (!linha || !["PENDENTE", "SUGERIDO"].includes(linha.status)) return null;
          linha.status = "CASADO";
          linha.financial_record_id = tituloId;
          linha.conciliado_em = new Date();
          return { ...linha };
        },
        marcarIgnorada: async (linhaId, companyId, observacao) => {
          const linha = linhas.get(Number(linhaId));
          if (!linha || !["PENDENTE", "SUGERIDO"].includes(linha.status)) return null;
          linha.status = "IGNORADO";
          linha.observacao = observacao || null;
          return { ...linha };
        },
        reabrir: async (linhaId) => {
          const linha = linhas.get(Number(linhaId));
          if (!linha || !["IGNORADO", "SUGERIDO"].includes(linha.status)) return null;
          linha.status = "PENDENTE";
          linha.sugestao_financial_record_id = null;
          linha.sugestao_motivo = null;
          return { ...linha };
        },
      }),
    ];
  });

  afterEach(() => {
    while (restores.length) restores.pop()();
  });

  test("importarOfx baixa o exato, sugere o provável e ignora linha sem título", async () => {
    titulos.set(1, tituloFake({ id: 1 }));
    titulos.set(2, tituloFake({
      id: 2, type: "DESPESA", amount: 89.9, due_date: "2026-12-07",
      description: "Boleto fornecedor", reference_type: null, reference_id: null, task_id: null,
    }));

    const resultado = await ConciliacaoService.importarOfx(user, {
      nome_arquivo: "extrato.ofx",
      conteudo: OFX_EXEMPLO,
    });

    assert.equal(resultado.importadas, 3);
    assert.equal(resultado.duplicadas, 0);
    assert.equal(resultado.importacao.banco, "001");
    assert.equal(resultado.importacao.conta, "12345-6");
    assert.equal(resultado.baixados.length, 1);
    assert.equal(resultado.baixados[0].tituloId, 1);
    assert.equal(resultado.baixados[0].confianca, "exato");
    assert.equal(resultado.sugestoes.length, 1);
    assert.equal(resultado.sugestoes[0].tituloId, 2);
    assert.equal(resultado.sugestoes[0].confianca, "provavel");

    // O título a receber virou PAGO por recebimento de origem conciliacao.
    assert.equal(titulos.get(1).status, "PAGO");
    assert.equal(recebimentos.length, 1);
    assert.equal(recebimentos[0].origem, "conciliacao");
    assert.equal(recebimentos[0].valor, 250);

    const linhasFinais = await ConciliacaoService.listarLinhas(user, {});
    const porValor = new Map(linhasFinais.map((l) => [Number(l.valor), l]));
    assert.equal(porValor.get(250).status, "CASADO");
    assert.equal(porValor.get(-89.9).status, "SUGERIDO");
    assert.equal(porValor.get(-89.9).sugestao_financial_record_id, 2);
    assert.equal(porValor.get(-120).status, "PENDENTE");
  });

  test("importarOfx duas vezes não duplica linhas por FITID", async () => {
    titulos.set(1, tituloFake({ id: 1 }));
    const primeira = await ConciliacaoService.importarOfx(user, { conteudo: OFX_EXEMPLO });
    assert.equal(primeira.importadas, 3);

    const segunda = await ConciliacaoService.importarOfx(user, { conteudo: OFX_EXEMPLO });
    assert.equal(segunda.importadas, 0);
    assert.equal(segunda.duplicadas, 3);
    assert.equal(segunda.baixados.length, 0);
    assert.equal(recebimentos.length, 1);
  });

  test("importarOfx rejeita conteúdo vazio e arquivo inválido", async () => {
    await assert.rejects(
      () => ConciliacaoService.importarOfx(user, { conteudo: "" }),
      (err) => err.statusCode === 400,
    );
    await assert.rejects(
      () => ConciliacaoService.importarOfx(user, { conteudo: "não é ofx" }),
      (err) => err.statusCode === 400,
    );
  });

  test("confirmarCasamento manual baixa DESPESA por pagamento e casa a linha", async () => {
    // Vencimento a 5 dias da linha: nem exato, nem provável — só o
    // operador casa manualmente.
    titulos.set(3, tituloFake({
      id: 3, type: "DESPESA", amount: 120, due_date: "2026-12-01",
      description: "Aluguel", reference_type: null, reference_id: null, task_id: null,
    }));
    await ConciliacaoService.importarOfx(user, { conteudo: OFX_EXEMPLO });
    const linhaAluguel = [...linhas.values()].find((l) => Number(l.valor) === -120);
    assert.equal(linhaAluguel.status, "PENDENTE");

    const { linha, titulo } = await ConciliacaoService.confirmarCasamento(user, linhaAluguel.id, {
      financial_record_id: 3,
    });

    assert.equal(linha.status, "CASADO");
    assert.equal(linha.financial_record_id, 3);
    assert.equal(titulo.status, "PAGO");
    assert.equal(pagamentos.length, 1);
    assert.equal(pagamentos[0].origem, "conciliacao");
    assert.equal(pagamentos[0].valor, 120);
    assert.equal(recebimentos.length, 0);
  });

  test("confirmarCasamento usa a sugestão quando nenhum título é informado", async () => {
    titulos.set(2, tituloFake({
      id: 2, type: "DESPESA", amount: 89.9, due_date: "2026-12-07",
      description: "Boleto fornecedor", reference_type: null, reference_id: null, task_id: null,
    }));
    await ConciliacaoService.importarOfx(user, { conteudo: OFX_EXEMPLO });
    const linhaBoleto = [...linhas.values()].find((l) => Number(l.valor) === -89.9);
    assert.equal(linhaBoleto.status, "SUGERIDO");

    const { linha, titulo } = await ConciliacaoService.confirmarCasamento(user, linhaBoleto.id, {});
    assert.equal(linha.status, "CASADO");
    assert.equal(titulo.status, "PAGO");
    assert.equal(pagamentos.length, 1);
  });

  test("confirmarCasamento recusa linha casada, título pago, cancelado e inexistente", async () => {
    titulos.set(1, tituloFake({ id: 1 }));
    titulos.set(4, tituloFake({ id: 4, status: "CANCELADO" }));
    titulos.set(5, tituloFake({ id: 5, status: "PAGO" }));
    await ConciliacaoService.importarOfx(user, { conteudo: OFX_EXEMPLO });
    const linhaCasada = [...linhas.values()].find((l) => Number(l.valor) === 250);
    const linhaPendente = [...linhas.values()].find((l) => Number(l.valor) === -120);

    await assert.rejects(
      () => ConciliacaoService.confirmarCasamento(user, linhaCasada.id, { financial_record_id: 1 }),
      (err) => err.statusCode === 409,
    );
    await assert.rejects(
      () => ConciliacaoService.confirmarCasamento(user, linhaPendente.id, { financial_record_id: 4 }),
      (err) => err.statusCode === 409,
    );
    await assert.rejects(
      () => ConciliacaoService.confirmarCasamento(user, linhaPendente.id, { financial_record_id: 5 }),
      (err) => err.statusCode === 409,
    );
    await assert.rejects(
      () => ConciliacaoService.confirmarCasamento(user, 999, { financial_record_id: 1 }),
      (err) => err.statusCode === 404,
    );
    await assert.rejects(
      () => ConciliacaoService.confirmarCasamento(user, linhaPendente.id, { financial_record_id: 999 }),
      (err) => err.statusCode === 404,
    );
    assert.equal(pagamentos.length, 0);
  });

  test("rejeitarCasamento ignora a linha e reabrir volta para PENDENTE; casada não reabre", async () => {
    titulos.set(1, tituloFake({ id: 1 }));
    await ConciliacaoService.importarOfx(user, { conteudo: OFX_EXEMPLO });
    const linhaPendente = [...linhas.values()].find((l) => Number(l.valor) === -120);
    const linhaCasada = [...linhas.values()].find((l) => Number(l.valor) === 250);

    const ignorada = await ConciliacaoService.rejeitarCasamento(user, linhaPendente.id, { observacao: "Não é nosso" });
    assert.equal(ignorada.status, "IGNORADO");
    assert.equal(ignorada.observacao, "Não é nosso");

    const reaberta = await ConciliacaoService.reabrirLinha(user, linhaPendente.id);
    assert.equal(reaberta.status, "PENDENTE");

    await assert.rejects(
      () => ConciliacaoService.reabrirLinha(user, linhaCasada.id),
      (err) => err.statusCode === 409,
    );
    await assert.rejects(
      () => ConciliacaoService.rejeitarCasamento(user, linhaCasada.id, {}),
      (err) => err.statusCode === 409,
    );
  });

  test("markPaid despacha por tipo: DESPESA registra pagamento, RECEITA recebimento", async () => {
    titulos.set(6, tituloFake({ id: 6, type: "DESPESA", amount: 40, description: "Conta de luz" }));
    titulos.set(7, tituloFake({ id: 7, type: "RECEITA", amount: 60 }));

    const paga = await FinanceiroService.markPaid(user, 6, { forma_pagamento: "Boleto" });
    assert.equal(paga.status, "PAGO");
    assert.equal(pagamentos.length, 1);
    assert.equal(pagamentos[0].forma_pagamento, "Boleto");
    assert.equal(recebimentos.length, 0);

    const recebida = await FinanceiroService.markPaid(user, 7);
    assert.equal(recebida.status, "PAGO");
    assert.equal(recebimentos.length, 1);
    assert.equal(pagamentos.length, 1);
  });
});
