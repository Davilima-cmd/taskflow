/**
 * Testes de fluxo — operacao de loja isolada (Passo 9 do plano).
 *
 * Cobre, sem banco:
 * - o validador do pedido (`server/modules/pedidos/validator.js`): os
 *   campos de chocolate (`sabor`, `tipo_casca`, `qtd_casca`) sao opcionais
 *   — pedido sem eles e aceito, com eles validos e aceito, com eles
 *   invalidos e rejeitado com 400. A regra por tipo de produto (obrigar
 *   so quando o produto for chocolate) depende do campo `tipo` do produto,
 *   que e do Passo 4 (ainda em andamento): ate la, opcional para todos.
 * - a montagem da operacao de loja: PDV (`/api/pdv`) e chat (`/api/chat`)
 *   seguem montados em `server/index.js`, com suas rotas nos routers.
 *   Verificacao por leitura estatica: o CI nao instala `express`, entao
 *   estes testes nao exigem os routers (mesmo padrao de
 *   `fluxo-permissoes-rotas.test.js`).
 * - a marcacao de isolamento: todos os arquivos de `server/modules/pdv/`
 *   e `server/modules/chat/` carregam o cabecalho OPERACAO DE LOJA, e
 *   nenhum dos dois modulos trata campos de chocolate.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  validateCreate,
  validateChocolateFields,
} = require("../server/modules/pedidos/validator");

function read(rel) {
  return fs.readFileSync(path.join(__dirname, "..", rel), "utf8");
}

function fakeRes() {
  const res = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  return res;
}

function runValidateCreate(body) {
  const req = { body };
  const res = fakeRes();
  let nextCalled = false;
  validateCreate(req, res, () => {
    nextCalled = true;
  });
  return { res, nextCalled };
}

test("pedido sem campos de chocolate e aceito", () => {
  const { res, nextCalled } = runValidateCreate({
    title: "Pedido 42",
    cliente: "Maria",
    items: [{ product_id: 7, quantity: 2, price: 39.9 }],
  });
  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, null);
});

test("pedido com campos de chocolate validos e aceito", () => {
  const { res, nextCalled } = runValidateCreate({
    title: "Ovo de chocolate",
    sabor: "Ao leite",
    tipo_casca: "Branco",
    qtd_casca: 2,
  });
  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, null);
});

test("qtd_casca aceita zero e string numerica", () => {
  assert.equal(validateChocolateFields({ qtd_casca: 0 }), null);
  assert.equal(validateChocolateFields({ qtd_casca: "2" }), null);
  const { nextCalled } = runValidateCreate({
    title: "Pedido sem casca",
    qtd_casca: 0,
  });
  assert.equal(nextCalled, true);
});

test("qtd_casca invalida e rejeitada com 400", () => {
  for (const qtd of ["abc", -1, 1.5, "1,5"]) {
    const { res, nextCalled } = runValidateCreate({
      title: "Pedido",
      qtd_casca: qtd,
    });
    assert.equal(nextCalled, false, `qtd_casca=${qtd} nao devia passar`);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /cascas/);
  }
});

test("sabor e tipo_casca nao-texto sao rejeitados com 400", () => {
  const { res, nextCalled } = runValidateCreate({
    title: "Pedido",
    sabor: 42,
  });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /sabor/);

  const segundo = runValidateCreate({ title: "Pedido", tipo_casca: true });
  assert.equal(segundo.nextCalled, false);
  assert.equal(segundo.res.statusCode, 400);
  assert.match(segundo.res.body.error, /casca/);
});

test("campos de chocolate ausentes ou nulos passam sem erro", () => {
  assert.equal(validateChocolateFields({}), null);
  assert.equal(
    validateChocolateFields({ sabor: null, tipo_casca: null, qtd_casca: null }),
    null,
  );
  assert.equal(validateChocolateFields(), null);
});

test("titulo continua obrigatorio", () => {
  const { res, nextCalled } = runValidateCreate({ sabor: "Ao leite" });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 400);
});

const indexJs = read("server/index.js");
const pdvRoutes = read("server/modules/pdv/routes.js");
const chatRoutes = read("server/modules/chat/routes.js");

test("PDV continua montado em /api/pdv com suas rotas", () => {
  assert.ok(indexJs.includes('const pdvRoutes = require("./modules/pdv");'));
  assert.ok(indexJs.includes('app.use("/api/pdv", pdvRoutes);'));
  assert.ok(pdvRoutes.includes('router.get("/products"'));
  assert.ok(pdvRoutes.includes('router.get("/customers"'));
  assert.ok(pdvRoutes.includes('router.post("/customers"'));
  assert.ok(pdvRoutes.includes('router.get("/sellers"'));
  assert.ok(pdvRoutes.includes('router.get("/summary"'));
  assert.ok(pdvRoutes.includes('router.post("/orders"'));
  assert.ok(pdvRoutes.includes('router.post("/orders/:id/pay"'));
});

test("chat continua montado em /api/chat com suas rotas", () => {
  assert.ok(indexJs.includes('const chatRoutes = require("./modules/chat");'));
  assert.ok(indexJs.includes('app.use("/api/chat", chatRoutes);'));
  assert.ok(chatRoutes.includes('router.get("/:channel/history"'));
  assert.ok(chatRoutes.includes('router.delete("/messages/:id"'));
});

const pdvFiles = [
  "server/modules/pdv/index.js",
  "server/modules/pdv/routes.js",
  "server/modules/pdv/controller.js",
  "server/modules/pdv/service.js",
  "server/modules/pdv/repository.js",
];
const chatFiles = [
  "server/modules/chat/index.js",
  "server/modules/chat/routes.js",
  "server/modules/chat/controller.js",
  "server/modules/chat/service.js",
  "server/modules/chat/repository.js",
];

test("PDV e chat carregam a marcacao de operacao de loja isolada", () => {
  for (const rel of [...pdvFiles, ...chatFiles]) {
    const source = read(rel);
    assert.ok(
      source.includes("OPERACAO DE LOJA"),
      `${rel} sem marcacao de operacao de loja`,
    );
    assert.ok(
      source.includes("docs/operacao-de-loja.md"),
      `${rel} sem referencia a docs/operacao-de-loja.md`,
    );
  }
});

test("PDV e chat nao tratam campos de chocolate", () => {
  for (const rel of [...pdvFiles, ...chatFiles]) {
    const source = read(rel);
    assert.ok(!source.includes("sabor"), `${rel} menciona sabor`);
    assert.ok(!source.includes("tipo_casca"), `${rel} menciona tipo_casca`);
    assert.ok(!source.includes("qtd_casca"), `${rel} menciona qtd_casca`);
  }
});
