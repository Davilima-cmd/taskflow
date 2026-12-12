/**
 * Testes de fluxo do Passo 4 (completar o Estoque) — node:test, sem banco.
 *
 * Cobertura:
 *   1. Tipo de produto — normalizeTipoProduto (aliases, default, inválido).
 *   2. normalizeProdutoPayload / normalizeCatalogoPayload aceitam `tipo`.
 *   3. Unificação dos cadastros — CatalogoService delega a EstoqueService.
 *   4. Reprocessamento — recomputeSaldos, diffSaldos e trava de escopo.
 *   5. Balanço — fluxo contagem → conferência → aplicação (inventario),
 *      contagem zero (ajuste), idempotência/retomada, reserva maior que
 *      a contagem, cancelar e validações.
 *   6. Reprocessar no service — trava em memória (409 em escopo
 *      sobreposto; escopos diferentes não conflitam).
 *
 * Padrão do lote 1 (tests/fluxo-*.test.js): fakes em memória e
 * `patchAll(alvo, stubs)` de tests/fluxo-fakes.js, `node --test`
 * (sem Postgres).
 */
const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
  createLedger,
  createPedidosFake,
  patchAll,
  flush,
} = require("./fluxo-fakes");
const { TIPOS_PRODUTO, normalizeTipoProduto } = require("../server/modules/estoque/tiposProduto");
const { normalizeProdutoPayload } = require("../server/modules/estoque/service");
const { normalizeCatalogoPayload } = require("../server/modules/catalogo/service");
const CatalogoService = require("../server/modules/catalogo/service");
const EstoqueService = require("../server/modules/estoque/service");
const BalancoService = require("../server/modules/estoque/balancoService");
const EstoqueRepository = require("../server/modules/estoque/repository");
const AuditService = require("../server/modules/audit/service");
const {
  recomputeSaldos,
  diffSaldos,
  buildReprocessamentoLockKey,
  escoposReprocessamentoConflitam,
} = require("../server/modules/estoque/reprocessamento");

const USUARIO = { id: 1, company_id: 10, role: "ADMIN" };

/** AuditService.record gravaria no banco: nos testes é só um stub. */
function stubAudit() {
  return patchAll(AuditService, { record: async () => null });
}

/**
 * Fake de produtos em memória para EstoqueRepository (usado pelos
 * testes de cadastro unificado): create/find/update/soft-delete.
 */
function createProdutosFake() {
  const produtos = [];
  let nextId = 1;

  const methods = {
    async createProduto(data) {
      const row = { id: nextId++, deleted_at: null, ...data };
      produtos.push(row);
      return { ...row };
    },
    async findProdutoById(id, companyId) {
      const row = produtos.find(
        (p) =>
          Number(p.id) === Number(id) &&
          !p.deleted_at &&
          (!companyId || Number(p.company_id) === Number(companyId)),
      );
      return row ? { ...row } : null;
    },
    async updateProduto(id, companyId, data) {
      const row = produtos.find(
        (p) =>
          Number(p.id) === Number(id) &&
          !p.deleted_at &&
          (!companyId || Number(p.company_id) === Number(companyId)),
      );
      if (!row) return null;
      Object.assign(row, data);
      return { ...row };
    },
    async softDeleteProduto(id, companyId) {
      const row = produtos.find(
        (p) =>
          Number(p.id) === Number(id) &&
          !p.deleted_at &&
          (!companyId || Number(p.company_id) === Number(companyId)),
      );
      if (!row) return false;
      row.deleted_at = new Date().toISOString();
      return true;
    },
  };

  return { produtos, methods };
}

/**
 * Fake de EstoqueRepository em memória para o fluxo de balanço:
 * guarda balanços e saldos como se o banco os tivesse gravado.
 * Os helpers `__saldo` / `__registrarMovimentoOrigem` ficam FORA de
 * `methods` para não serem instalados no repositório real.
 */
function createBalancoRepositoryFake() {
  const balancos = new Map();
  const saldos = new Map(); // "produto:armazem" -> { product_id, armazem_id, quantity, reserved_quantity }
  const movimentosOrigem = new Set();
  let proximoBalancoId = 1;
  let proximoItemId = 1;

  const methods = {
    listSaldos(companyId, filters = {}) {
      const rows = [...saldos.values()].filter((s) => {
        if (filters.armazem_id && Number(s.armazem_id) !== Number(filters.armazem_id)) return false;
        if (filters.product_id && Number(s.product_id) !== Number(filters.product_id)) return false;
        return true;
      });
      return Promise.resolve(rows);
    },
    listArmazens() {
      return Promise.resolve([{ id: 1, nome: "Depósito 1" }]);
    },
    findProdutoById(id) {
      return Promise.resolve({ id: Number(id), name: `Produto ${id}` });
    },
    createBalanco(payload) {
      const id = proximoBalancoId++;
      const balanco = {
        id,
        company_id: payload.company_id,
        armazem_id: payload.armazem_id,
        status: "EM_CONTAGEM",
        observacoes: payload.observacoes || null,
        criado_por: payload.criado_por,
        conferido_por: null,
        aplicado_por: null,
        aplicado_em: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        itens: payload.itens.map((i) => ({
          id: proximoItemId++,
          product_id: i.product_id,
          quantidade_sistema: i.quantidade_sistema,
          quantidade_contada: i.quantidade_contada,
        })),
      };
      balancos.set(id, balanco);
      return Promise.resolve({ id });
    },
    findBalancoById(id, companyId) {
      const balanco = balancos.get(Number(id));
      if (!balanco || balanco.company_id !== companyId) return Promise.resolve(null);
      return Promise.resolve({ ...balanco, itens: balanco.itens.map((i) => ({ ...i })) });
    },
    listBalancos(companyId, filters = {}) {
      const rows = [...balancos.values()]
        .filter((b) => b.company_id === companyId)
        .filter((b) => !filters.status || b.status === filters.status)
        .map((b) => ({
          ...b,
          total_itens: b.itens.length,
          itens_com_diferenca: b.itens.filter(
            (i) => Number(i.quantidade_contada) !== Number(i.quantidade_sistema),
          ).length,
        }));
      return Promise.resolve(rows);
    },
    updateBalancoItem(itemId, balancoId, companyId, quantidadeContada) {
      const balanco = balancos.get(Number(balancoId));
      if (!balanco || balanco.company_id !== companyId || balanco.status !== "EM_CONTAGEM") {
        return Promise.resolve(false);
      }
      const item = balanco.itens.find((i) => Number(i.id) === Number(itemId));
      if (!item) return Promise.resolve(false);
      item.quantidade_contada = Number(quantidadeContada);
      return Promise.resolve(true);
    },
    transicionarBalanco(id, companyId, de, para, extras = {}) {
      const balanco = balancos.get(Number(id));
      if (!balanco || balanco.company_id !== companyId || !de.includes(balanco.status)) {
        return Promise.resolve(false);
      }
      balanco.status = para;
      Object.assign(balanco, extras);
      return Promise.resolve(true);
    },
    claimBalancoParaAplicacao(id, companyId) {
      const balanco = balancos.get(Number(id));
      if (
        !balanco ||
        balanco.company_id !== companyId ||
        !["EM_CONFERENCIA", "APLICANDO"].includes(balanco.status)
      ) {
        return Promise.resolve(null);
      }
      balanco.status = "APLICANDO";
      return Promise.resolve({ ...balanco, itens: balanco.itens.map((i) => ({ ...i })) });
    },
    marcarBalancoAplicado(id, companyId, aplicadoPor) {
      const balanco = balancos.get(Number(id));
      if (!balanco || balanco.company_id !== companyId) return Promise.resolve(false);
      balanco.status = "APLICADO";
      balanco.aplicado_por = aplicadoPor;
      balanco.aplicado_em = new Date().toISOString();
      return Promise.resolve(true);
    },
    existeMovimentoOrigem(companyId, origemTipo, origemId, tipo, produtoId) {
      return Promise.resolve(
        movimentosOrigem.has(`${origemTipo}:${origemId}:${tipo}:${produtoId}`),
      );
    },
  };

  return {
    methods,
    balancos,
    saldos,
    __saldo(produtoId, armazemId, quantity, reserved) {
      saldos.set(`${produtoId}:${armazemId}`, {
        product_id: Number(produtoId),
        armazem_id: Number(armazemId),
        quantity: Number(quantity),
        reserved_quantity: Number(reserved),
        available_quantity: Number(quantity) - Number(reserved),
      });
    },
    __registrarMovimentoOrigem(origemTipo, origemId, tipo, produtoId) {
      movimentosOrigem.add(`${origemTipo}:${origemId}:${tipo}:${produtoId}`);
    },
  };
}

/** Instala o fake de balanço no repositório real + stub de auditoria. */
function instalaBalancoFake(fake) {
  const restores = [
    patchAll(EstoqueRepository, fake.methods),
    stubAudit(),
  ];
  return () => {
    while (restores.length) restores.pop()();
  };
}

// ---------------------------------------------------------------------------
// 1. Tipo de produto
// ---------------------------------------------------------------------------
test("tiposProduto: lista canônica e padrão", () => {
  assert.deepEqual(TIPOS_PRODUTO, [
    "produzido",
    "materia_prima",
    "insumo",
    "mercadoria",
    "outro",
  ]);
  assert.equal(normalizeTipoProduto(), "produzido");
  assert.equal(normalizeTipoProduto(""), "produzido");
  assert.equal(normalizeTipoProduto(null), "produzido");
});

test("tiposProduto: aliases e variações de escrita", () => {
  assert.equal(normalizeTipoProduto("Matéria-prima"), "materia_prima");
  assert.equal(normalizeTipoProduto("materia prima"), "materia_prima");
  assert.equal(normalizeTipoProduto("MATÉRIA_PRIMA"), "materia_prima");
  assert.equal(normalizeTipoProduto("produto"), "produzido");
  assert.equal(normalizeTipoProduto("acabado"), "produzido");
  assert.equal(normalizeTipoProduto("revenda"), "mercadoria");
  assert.equal(normalizeTipoProduto("mercadoria"), "mercadoria");
  assert.equal(normalizeTipoProduto("insumo"), "insumo");
  assert.equal(normalizeTipoProduto("outro"), "outro");
  assert.equal(normalizeTipoProduto("  Insumo  "), "insumo");
});

test("tiposProduto: valor desconhecido vira erro 400", () => {
  const erro = assert.throws(() => normalizeTipoProduto("lixo"));
  assert.equal(erro.statusCode, 400);
  assert.match(erro.message, /Tipo de produto inválido/);
});

// ---------------------------------------------------------------------------
// 2. Payloads com tipo
// ---------------------------------------------------------------------------
test("normalizeProdutoPayload: aceita tipo e sincroniza descrição", () => {
  const out = normalizeProdutoPayload({
    nome: "Café",
    unidade: "KG",
    tipo: "materia_prima",
    sku: "CAFE-1",
    observacoes: "Arábica",
    preco_venda: 10,
  });
  assert.equal(out.tipo, "materia_prima");
  assert.equal(out.nome, "Café");
  assert.equal(out.name, "Café");
  assert.equal(out.description, "Arábica");
  assert.equal(out.unidade, "KG");
  assert.equal(out.sku, "CAFE-1");
  assert.equal(out.preco_venda, 10);
  assert.equal(out.price, 10);
});

test("normalizeProdutoPayload: tipo inválido vira erro 400", () => {
  assert.throws(
    () => normalizeProdutoPayload({ nome: "X", tipo: "lixo" }),
    (err) => err.statusCode === 400,
  );
});

test("normalizeProdutoPayload: description preenche observacoes e vice-versa", () => {
  const a = normalizeProdutoPayload({ nome: "A", description: "Desc" });
  assert.equal(a.observacoes, "Desc");
  const b = normalizeProdutoPayload({ nome: "B", observacoes: "Obs" });
  assert.equal(b.description, "Obs");
});

test("normalizeCatalogoPayload: aceita tipo e campos do estoque", () => {
  const out = normalizeCatalogoPayload({
    name: "Bolo",
    description: "Chocolate",
    price: 25,
    category: "Bolos",
    tipo: "produzido",
    unidade: "UN",
    estoque_minimo: 2,
    preco_custo: 10,
  });
  assert.equal(out.tipo, "produzido");
  assert.equal(out.name, "Bolo");
  assert.equal(out.unidade, "UN");
  assert.equal(out.estoque_minimo, 2);
  assert.equal(out.preco_custo, 10);
});

test("normalizeCatalogoPayload: tipo inválido vira erro 400", () => {
  assert.throws(
    () => normalizeCatalogoPayload({ name: "X", tipo: "lixo" }),
    (err) => err.statusCode === 400,
  );
});

// ---------------------------------------------------------------------------
// 3. Unificação dos cadastros (CatalogoService → EstoqueService)
// ---------------------------------------------------------------------------
test("catalogo unificado: create persiste o tipo via EstoqueService", async () => {
  const fake = createProdutosFake();
  const restores = [patchAll(EstoqueRepository, fake.methods), stubAudit()];
  try {
    await EstoqueService.createProduto(USUARIO, {
      nome: "Bolo",
      tipo: "produzido",
      unidade: "UN",
      preco_venda: 30,
    });
    const produto = fake.produtos[0];
    assert.equal(produto.name, "Bolo");
    assert.equal(produto.tipo, "produzido");

    // Agora pelo catálogo: o mesmo caminho de escrita.
    const criado = await CatalogoService.create(USUARIO, {
      name: "Farinha",
      tipo: "materia_prima",
      price: 8,
      category: "Insumos",
    });
    assert.equal(criado.tipo, "materia_prima");
    assert.equal(criado.name, "Farinha");
    assert.equal(criado.preco_venda, 8);
    assert.equal(fake.produtos.length, 2);
  } finally {
    while (restores.length) restores.pop()();
  }
});

test("catalogo unificado: create com tipo inválido vira erro 400", async () => {
  await assert.rejects(
    CatalogoService.create(USUARIO, { name: "X", tipo: "lixo" }),
    (err) => err.statusCode === 400,
  );
});

test("catalogo unificado: update preserva o resto e remove mantém a mensagem", async () => {
  const fake = createProdutosFake();
  const restores = [patchAll(EstoqueRepository, fake.methods), stubAudit()];
  try {
    const criado = await CatalogoService.create(USUARIO, {
      name: "Bolo",
      tipo: "produzido",
      price: 30,
      category: "Bolos",
    });
    const id = criado.id;

    // Só o preço: nome, categoria e tipo não podem sumir.
    const atualizado = await CatalogoService.update(USUARIO, id, { price: 35 });
    assert.equal(atualizado.preco_venda, 35);
    assert.equal(atualizado.name, "Bolo");
    assert.equal(atualizado.tipo, "produzido");
    assert.equal(atualizado.category, "Bolos");

    // Troca de tipo.
    const comTipo = await CatalogoService.update(USUARIO, id, {
      tipo: "materia_prima",
    });
    assert.equal(comTipo.tipo, "materia_prima");

    const removido = await CatalogoService.remove(USUARIO, id);
    assert.equal(removido.message, "Producto removido.");
    assert.equal(fake.produtos[0].deleted_at != null, true);
  } finally {
    while (restores.length) restores.pop()();
  }
});

// ---------------------------------------------------------------------------
// 4. Reprocessamento (funções puras)
// ---------------------------------------------------------------------------
test("reprocessamento: replay recalcula saldos do zero, em ordem", () => {
  const { saldos, ignorados } = recomputeSaldos([
    { id: 1, product_id: 1, armazem_id: 1, tipo: "entrada", quantidade: 10 },
    { id: 2, product_id: 1, armazem_id: 1, tipo: "reserva", quantidade: 4 },
    { id: 3, product_id: 1, armazem_id: 1, tipo: "cancelamento", quantidade: 1 },
    { id: 4, product_id: 1, armazem_id: 1, tipo: "saida", quantidade: 2 },
    { id: 5, product_id: 1, armazem_id: 1, tipo: "ajuste", quantidade: -1 },
    { id: 6, product_id: 1, armazem_id: 1, tipo: "inventario", quantidade: 20 },
    { id: 7, product_id: 1, armazem_id: 1, tipo: "transferencia", quantidade: -3, armazem_destino_id: 2 },
    { id: 8, product_id: 1, armazem_id: 2, tipo: "transferencia", quantidade: 3 },
  ]);
  assert.equal(ignorados, 0);
  const origem = saldos.find((s) => s.armazem_id === 1);
  const destino = saldos.find((s) => s.armazem_id === 2);
  assert.equal(origem.quantity, 17);
  assert.equal(origem.reserved_quantity, 3);
  assert.equal(origem.available_quantity, 14);
  assert.equal(destino.quantity, 3);
  assert.equal(destino.reserved_quantity, 0);
});

test("reprocessamento: ignora linhas sem produto/depósito e quantidade zero", () => {
  const { saldos, ignorados } = recomputeSaldos([
    { id: 1, product_id: null, armazem_id: 1, tipo: "entrada", quantidade: 5 },
    { id: 2, product_id: 1, armazem_id: 1, tipo: "entrada", quantidade: 0 },
    { id: 3, product_id: 1, armazem_id: 1, tipo: "entrada", quantidade: 4 },
  ]);
  assert.equal(ignorados, 2);
  assert.equal(saldos.length, 1);
  assert.equal(saldos[0].quantity, 4);
});

test("reprocessamento: histórico inconsistente falha alto com o id do movimento", () => {
  assert.throws(
    () =>
      recomputeSaldos([
        { id: 41, product_id: 1, armazem_id: 1, tipo: "reserva", quantidade: 5 },
      ]),
    (err) => err.statusCode === 400 && /#41/.test(err.message),
  );
});

test("diffSaldos: marca divergência, órfão vai para zero, igual não diverge", () => {
  const divergencias = diffSaldos(
    [
      { product_id: 1, armazem_id: 1, quantity: 10, reserved_quantity: 2, available_quantity: 8 },
      { product_id: 2, armazem_id: 1, quantity: 5, reserved_quantity: 0, available_quantity: 5 },
    ],
    [
      { product_id: 1, armazem_id: 1, quantity: 8, reserved_quantity: 2 },
      { product_id: 3, armazem_id: 1, quantity: 4, reserved_quantity: 1 },
      { product_id: 2, armazem_id: 1, quantity: 5, reserved_quantity: 0 },
    ],
  );
  const d1 = divergencias.find((d) => d.product_id === 1);
  const d2 = divergencias.find((d) => d.product_id === 2);
  const d3 = divergencias.find((d) => d.product_id === 3);
  assert.equal(d1.divergente, true);
  assert.deepEqual(d1.depois, { quantity: 10, reserved_quantity: 2, available_quantity: 8 });
  assert.equal(d2.divergente, false);
  assert.equal(d3.divergente, true);
  assert.deepEqual(d3.depois, { quantity: 0, reserved_quantity: 0, available_quantity: 0 });
});

test("reprocessamento: chave da trava e conflito de escopos", () => {
  assert.equal(
    buildReprocessamentoLockKey(10, 1, 1),
    "reprocessar_estoque:10:1:1",
  );
  assert.equal(
    buildReprocessamentoLockKey(10, null, null),
    "reprocessar_estoque:10:todos:todos",
  );
  const todos = { companyId: 10, produtoId: null, armazemId: null };
  const produto1 = { companyId: 10, produtoId: 1, armazemId: null };
  const produto2 = { companyId: 10, produtoId: 2, armazemId: null };
  const armazem2 = { companyId: 10, produtoId: null, armazemId: 2 };
  assert.equal(escoposReprocessamentoConflitam(todos, produto1), true);
  assert.equal(escoposReprocessamentoConflitam(produto1, produto2), false);
  assert.equal(escoposReprocessamentoConflitam(produto1, produto1), true);
  assert.equal(escoposReprocessamentoConflitam(produto1, armazem2), true);
  assert.equal(
    escoposReprocessamentoConflitam({ companyId: 11, produtoId: 1, armazemId: null }, produto1),
    false,
  );
});

// ---------------------------------------------------------------------------
// 5. Balanço
// ---------------------------------------------------------------------------
test("balanço: criação tira snapshot do saldo físico e valida itens", async () => {
  const fake = createBalancoRepositoryFake();
  fake.__saldo(1, 1, 10, 0);
  fake.__saldo(2, 1, 5, 1);
  const restore = instalaBalancoFake(fake);
  try {
    const balanco = await BalancoService.createBalanco(USUARIO, {
      armazem_id: 1,
      itens: [
        { produto_id: 1, quantidade_contada: 9 },
        { produto_id: 2, quantidade_contada: 5 },
      ],
    });
    assert.equal(balanco.status, "EM_CONTAGEM");
    assert.equal(balanco.itens.length, 2);
    assert.equal(balanco.itens[0].quantidade_sistema, 10);
    assert.equal(balanco.itens[0].diferenca, -1);
    assert.equal(balanco.itens[1].diferenca, 0);
    assert.equal(balanco.itens_com_diferenca, 1);

    // Sem depósito, sem itens, duplicata, contagem negativa, depósito inexistente.
    await assert.rejects(
      BalancoService.createBalanco(USUARIO, { itens: [{ produto_id: 1, quantidade_contada: 1 }] }),
      (err) => err.statusCode === 400,
    );
    await assert.rejects(
      BalancoService.createBalanco(USUARIO, { armazem_id: 1, itens: [] }),
      (err) => err.statusCode === 400,
    );
    await assert.rejects(
      BalancoService.createBalanco(USUARIO, {
        armazem_id: 1,
        itens: [
          { produto_id: 1, quantidade_contada: 1 },
          { produto_id: 1, quantidade_contada: 2 },
        ],
      }),
      (err) => err.statusCode === 400,
    );
    await assert.rejects(
      BalancoService.createBalanco(USUARIO, {
        armazem_id: 1,
        itens: [{ produto_id: 1, quantidade_contada: -1 }],
      }),
      (err) => err.statusCode === 400,
    );
    await assert.rejects(
      BalancoService.createBalanco(USUARIO, { armazem_id: 99, itens: [{ produto_id: 1, quantidade_contada: 1 }] }),
      (err) => err.statusCode === 404,
    );
  } finally {
    restore();
  }
});

test("balanço: edição da contagem só em EM_CONTAGEM", async () => {
  const fake = createBalancoRepositoryFake();
  fake.__saldo(1, 1, 10, 0);
  const restore = instalaBalancoFake(fake);
  try {
    const criado = await BalancoService.createBalanco(USUARIO, {
      armazem_id: 1,
      itens: [{ produto_id: 1, quantidade_contada: 9 }],
    });
    const itemId = criado.itens[0].id;
    const editado = await BalancoService.atualizarItemBalanco(USUARIO, criado.id, itemId, 11);
    assert.equal(editado.itens[0].quantidade_contada, 11);
    assert.equal(editado.itens[0].diferenca, 1);

    await BalancoService.conferirBalanco(USUARIO, criado.id);
    await assert.rejects(
      BalancoService.atualizarItemBalanco(USUARIO, criado.id, itemId, 5),
      (err) => err.statusCode === 409,
    );
  } finally {
    restore();
  }
});

test("balanço: conferir duas vezes vira 409; aplicar antes de conferir vira 409", async () => {
  const fake = createBalancoRepositoryFake();
  fake.__saldo(1, 1, 10, 0);
  const restore = instalaBalancoFake(fake);
  try {
    const criado = await BalancoService.createBalanco(USUARIO, {
      armazem_id: 1,
      itens: [{ produto_id: 1, quantidade_contada: 10 }],
    });
    await assert.rejects(
      BalancoService.aplicarBalanco(USUARIO, criado.id),
      (err) => err.statusCode === 409,
    );
    await BalancoService.conferirBalanco(USUARIO, criado.id);
    await assert.rejects(
      BalancoService.conferirBalanco(USUARIO, criado.id),
      (err) => err.statusCode === 409,
    );
  } finally {
    restore();
  }
});

test("balanço: aplicar grava inventario; item sem diferença não gera movimento", async () => {
  const fake = createBalancoRepositoryFake();
  fake.__saldo(1, 1, 10, 0);
  fake.__saldo(2, 1, 5, 1);
  const restores = [
    instalaBalancoFake(fake),
    patchAll(EstoqueService, {
      registrarMovimento: async (user, payload) => {
        fake.__registrarMovimentoOrigem(
          payload.origem_tipo,
          payload.origem_id,
          payload.tipo,
          payload.produto_id,
        );
        return { tipo: payload.tipo, produto_id: payload.produto_id };
      },
    }),
  ];
  try {
    const criado = await BalancoService.createBalanco(USUARIO, {
      armazem_id: 1,
      itens: [
        { produto_id: 1, quantidade_contada: 12 },
        { produto_id: 2, quantidade_contada: 5 },
      ],
    });
    await BalancoService.conferirBalanco(USUARIO, criado.id);
    const aplicado = await BalancoService.aplicarBalanco(USUARIO, criado.id);
    assert.equal(aplicado.status, "APLICADO");
    assert.equal(aplicado.itens_aplicados, 1);
    assert.equal(aplicado.itens_sem_diferenca, 1);
    assert.equal(aplicado.ja_aplicado, false);
  } finally {
    while (restores.length) restores.pop()();
  }
});

test("balanço: contagem zero vira ajuste negativo, não inventario", async () => {
  const fake = createBalancoRepositoryFake();
  fake.__saldo(1, 1, 5, 0);
  const movimentos = [];
  const restores = [
    instalaBalancoFake(fake),
    patchAll(EstoqueService, {
      registrarMovimento: async (user, payload) => {
        movimentos.push(payload);
        return payload;
      },
    }),
  ];
  try {
    const criado = await BalancoService.createBalanco(USUARIO, {
      armazem_id: 1,
      itens: [{ produto_id: 1, quantidade_contada: 0 }],
    });
    await BalancoService.conferirBalanco(USUARIO, criado.id);
    await BalancoService.aplicarBalanco(USUARIO, criado.id);
    assert.equal(movimentos.length, 1);
    assert.equal(movimentos[0].tipo, "ajuste");
    assert.equal(movimentos[0].quantidade, -5);
    assert.equal(movimentos[0].origem_tipo, "balanco");
  } finally {
    while (restores.length) restores.pop()();
  }
});

test("balanço: segunda aplicação é idempotente (ja_aplicado)", async () => {
  const fake = createBalancoRepositoryFake();
  fake.__saldo(1, 1, 10, 0);
  const restores = [
    instalaBalancoFake(fake),
    patchAll(EstoqueService, {
      registrarMovimento: async (user, payload) => {
        fake.__registrarMovimentoOrigem(
          payload.origem_tipo,
          payload.origem_id,
          payload.tipo,
          payload.produto_id,
        );
        return payload;
      },
    }),
  ];
  try {
    const criado = await BalancoService.createBalanco(USUARIO, {
      armazem_id: 1,
      itens: [{ produto_id: 1, quantidade_contada: 11 }],
    });
    await BalancoService.conferirBalanco(USUARIO, criado.id);
    const primeira = await BalancoService.aplicarBalanco(USUARIO, criado.id);
    assert.equal(primeira.itens_aplicados, 1);
    const segunda = await BalancoService.aplicarBalanco(USUARIO, criado.id);
    assert.equal(segunda.ja_aplicado, true);
    assert.equal(segunda.itens_aplicados, 0);
    assert.equal(segunda.status, "APLICADO");
  } finally {
    while (restores.length) restores.pop()();
  }
});

test("balanço: retomada após falha no meio pula itens já aplicados", async () => {
  const fake = createBalancoRepositoryFake();
  fake.__saldo(1, 1, 10, 0);
  fake.__saldo(2, 1, 5, 0);
  const movimentos = [];
  const restores = [instalaBalancoFake(fake)];
  try {
    const criado = await BalancoService.createBalanco(USUARIO, {
      armazem_id: 1,
      itens: [
        { produto_id: 1, quantidade_contada: 12 },
        { produto_id: 2, quantidade_contada: 7 },
      ],
    });
    await BalancoService.conferirBalanco(USUARIO, criado.id);

    // Primeira tentativa: aplica o item 1 e falha no item 2.
    let chamadas = 0;
    const restoreParcial = patchAll(EstoqueService, {
      registrarMovimento: async (user, payload) => {
        chamadas += 1;
        if (chamadas === 1) {
          fake.__registrarMovimentoOrigem(
            payload.origem_tipo,
            payload.origem_id,
            payload.tipo,
            payload.produto_id,
          );
          movimentos.push(payload);
          return payload;
        }
        throw new Error("falha simulada no meio da aplicação");
      },
    });
    await assert.rejects(BalancoService.aplicarBalanco(USUARIO, criado.id));
    restoreParcial();

    // Segunda tentativa: item 1 já aplicado é pulado; item 2 aplica.
    const restoreCompleto = patchAll(EstoqueService, {
      registrarMovimento: async (user, payload) => {
        fake.__registrarMovimentoOrigem(
          payload.origem_tipo,
          payload.origem_id,
          payload.tipo,
          payload.produto_id,
        );
        movimentos.push(payload);
        return payload;
      },
    });
    const retomado = await BalancoService.aplicarBalanco(USUARIO, criado.id);
    restoreCompleto();
    assert.equal(retomado.status, "APLICADO");
    assert.equal(retomado.itens_aplicados, 1);
    assert.equal(retomado.itens_ja_aplicados, 1);
    assert.equal(movimentos.length, 2);
    assert.deepEqual(
      movimentos.map((m) => m.produto_id).sort(),
      [1, 2],
    );
  } finally {
    while (restores.length) restores.pop()();
  }
});

test("balanço: reserva maior que a contagem bloqueia a aplicação", async () => {
  const fake = createBalancoRepositoryFake();
  fake.__saldo(1, 1, 10, 8); // físico 10, reservado 8
  const ledger = createLedger();
  ledger.setSaldo(1, 1, 10, 8);
  // install() troca EstoqueService.registrarMovimento pelo livro em
  // memória (regras reais do domínio) — depois o fake de balanço
  // assume os métodos de repositório.
  const pedidos = createPedidosFake(ledger);
  const restores = [pedidos.install(), instalaBalancoFake(fake)];
  try {
    const criado = await BalancoService.createBalanco(USUARIO, {
      armazem_id: 1,
      itens: [{ produto_id: 1, quantidade_contada: 5 }],
    });
    await BalancoService.conferirBalanco(USUARIO, criado.id);
    await assert.rejects(
      BalancoService.aplicarBalanco(USUARIO, criado.id),
      (err) => /reserv/ig.test(err.message),
    );
    const parado = await BalancoService.getBalanco(USUARIO, criado.id);
    assert.equal(parado.status, "APLICANDO");
  } finally {
    while (restores.length) restores.pop()();
  }
});

test("balanço: cancelar só antes de aplicar", async () => {
  const fake = createBalancoRepositoryFake();
  fake.__saldo(1, 1, 10, 0);
  const restore = instalaBalancoFake(fake);
  try {
    const criado = await BalancoService.createBalanco(USUARIO, {
      armazem_id: 1,
      itens: [{ produto_id: 1, quantidade_contada: 10 }],
    });
    const cancelado = await BalancoService.cancelarBalanco(USUARIO, criado.id);
    assert.equal(cancelado.status, "CANCELADO");
    await assert.rejects(
      BalancoService.cancelarBalanco(USUARIO, criado.id),
      (err) => err.statusCode === 409,
    );
    await assert.rejects(
      BalancoService.getBalanco(USUARIO, 9999),
      (err) => err.statusCode === 404,
    );
  } finally {
    restore();
  }
});

// ---------------------------------------------------------------------------
// 6. Reprocessar no service (trava em memória)
// ---------------------------------------------------------------------------
test("reprocessar: segunda chamada sobreposta vira 409; produtos diferentes não conflitam", async () => {
  // O repositório fica parado no gate: a 1ª chamada segura o escopo
  // do produto 1 enquanto as outras tentam entrar.
  let liberarGate;
  const gate = new Promise((resolve) => {
    liberarGate = resolve;
  });
  let chamadas = 0;
  const restores = [
    patchAll(EstoqueRepository, {
      reprocessarEstoque: async () => {
        chamadas += 1;
        await gate;
        return {
          escopo: {},
          movimentos_reprocessados: 1,
          movimentos_ignorados: 0,
          saldos_avaliados: 1,
          saldos_corrigidos: 1,
          divergencias: [],
        };
      },
    }),
    stubAudit(),
  ];
  try {
    const primeira = EstoqueService.reprocessarEstoque(USUARIO, {
      produto_id: 1,
    });
    await flush(0);
    assert.equal(chamadas, 1, "a 1ª chamada deve ter entrado no repositório");

    // Mesmo escopo e escopo "todos" conflitam com o produto 1 em andamento.
    await assert.rejects(
      EstoqueService.reprocessarEstoque(USUARIO, { produto_id: 1 }),
      (err) => err.statusCode === 409,
    );
    await assert.rejects(
      EstoqueService.reprocessarEstoque(USUARIO, {}),
      (err) => err.statusCode === 409,
    );

    // Produto diferente não conflita: entra no repositório também.
    const outra = EstoqueService.reprocessarEstoque(USUARIO, {
      produto_id: 2,
    });
    await flush(0);
    assert.equal(chamadas, 2, "produto diferente deve entrar em paralelo");

    liberarGate();
    const resultadoPrimeira = await primeira;
    const resultadoOutra = await outra;
    assert.equal(resultadoPrimeira.movimentos_reprocessados, 1);
    assert.equal(
      resultadoPrimeira.lock_key,
      "reprocessar_estoque:10:1:todos",
    );
    assert.equal(resultadoOutra.lock_key, "reprocessar_estoque:10:2:todos");
  } finally {
    liberarGate();
    while (restores.length) restores.pop()();
  }
});
