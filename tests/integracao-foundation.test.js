const test = require("node:test");
const assert = require("node:assert/strict");

const {
  normalizeClientePayload,
  buildDuplicateKey,
} = require("../server/modules/integracao/service");

test("normalizeClientePayload exige nome e aplica defaults do cadastro simples", () => {
  const payload = normalizeClientePayload({ telefone: "(11) 99999-8888" });

  assert.equal(payload.nome, "");
  assert.equal(payload.status, "ativo");
  assert.equal(payload.telefone, "(11) 99999-8888");
});

test("buildDuplicateKey retorna critério de duplicidade por documento ou nome+telefone", () => {
  const key = buildDuplicateKey({
    documento: "123",
    nome: "Ana",
    telefone: "(11) 2222-3333",
  });
  assert.deepEqual(key, { documento: "123" });

  const fallback = buildDuplicateKey({
    nome: "Ana",
    telefone: "(11) 2222-3333",
  });
  assert.deepEqual(fallback, { nome: "Ana", telefone: "(11) 2222-3333" });
});
