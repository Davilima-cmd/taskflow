/**
 * Testes de fluxo — unificação clientes × customers (Passo 5, item 3).
 *
 * O PDV era o único consumidor da tabela legada `customers`; a partir
 * deste lote ele lê e escreve `clientes` (cadastro único da Integração).
 * O teste espiona o SQL emitido pelo repositório (com `db.query` em
 * memória) e confere o alvo, os filtros e o mapeamento de campos que o
 * frontend já usa (name/phone/notes). Sem banco.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { describe, beforeEach, afterEach } = require("node:test");
const db = require("../server/db");
const PdvRepository = require("../server/modules/pdv/repository");
const { patchAll } = require("./fluxo-fakes");

describe("PdvRepository usa clientes como cadastro único", () => {
  let restores;
  let ultimoSql;
  let ultimosParams;
  let linhas;

  beforeEach(() => {
    ultimoSql = "";
    ultimosParams = [];
    linhas = [
      { id: 1, name: "Ana", phone: "11999990000", email: "ana@exemplo.com", notes: "", company_id: 1 },
    ];
    restores = [
      patchAll(db, {
        query: async (sql, params = []) => {
          ultimoSql = String(sql);
          ultimosParams = params;
          // O INSERT ... RETURNING * devolve a linha de `clientes`
          // (colunas em português); o SELECT devolve o formato mapeado.
          if (/INSERT INTO clientes/i.test(ultimoSql)) {
            return {
              rows: [
                {
                  id: 2,
                  nome: "Bia",
                  telefone: "11888880000",
                  email: "bia@exemplo.com",
                  observacoes: "Cliente do bairro",
                  company_id: 1,
                },
              ],
            };
          }
          return { rows: linhas.map((l) => ({ ...l })) };
        },
      }),
    ];
  });

  afterEach(() => {
    while (restores.length) restores.pop()();
  });

  test("customers() lê de clientes, só ativos, com nome/telefone mapeados", async () => {
    const rows = await PdvRepository.customers(1, "Ana");

    assert.match(ultimoSql, /FROM clientes/);
    assert.doesNotMatch(ultimoSql, /customers/);
    assert.match(ultimoSql, /nome AS name/);
    assert.match(ultimoSql, /telefone AS phone/);
    assert.match(ultimoSql, /observacoes AS notes/);
    assert.match(ultimoSql, /COALESCE\(status, 'ativo'\) = 'ativo'/);
    assert.match(ultimoSql, /nome LIKE/);
    assert.match(ultimoSql, /telefone LIKE/);
    assert.deepEqual(ultimosParams, [1, "%Ana%", "%Ana%"]);
    assert.equal(rows[0].name, "Ana");
  });

  test("customers() sem busca não adiciona filtro de nome/telefone", async () => {
    await PdvRepository.customers(1);
    assert.match(ultimoSql, /FROM clientes/);
    assert.doesNotMatch(ultimoSql, /LIKE/);
    assert.deepEqual(ultimosParams, [1]);
  });

  test("createCustomer() insere em clientes e devolve name/phone/notes", async () => {
    const criado = await PdvRepository.createCustomer({
      name: "  Bia  ",
      phone: "11888880000",
      email: "bia@exemplo.com",
      notes: "Cliente do bairro",
      company_id: 1,
    });

    assert.match(ultimoSql, /INSERT INTO clientes/);
    assert.doesNotMatch(ultimoSql, /customers/);
    assert.match(ultimoSql, /tenant_id, company_id, nome, telefone, email, observacoes/);
    // tenant_id recebe o company_id (mesmo padrão do cadastro da Integração).
    assert.deepEqual(ultimosParams, [
      1,
      1,
      "Bia",
      "11888880000",
      "bia@exemplo.com",
      "Cliente do bairro",
    ]);
    assert.equal(criado.name, "Bia");
    assert.equal(criado.phone, "11888880000");
    assert.equal(criado.notes, "Cliente do bairro");
  });
});
