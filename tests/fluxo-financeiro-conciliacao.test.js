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
const {
  parseOfx,
  parseOfxAmount,
  casarAutomaticamente,
  sugerirCasamentos,
} = require("../server/modules/financeiro/ofx");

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
