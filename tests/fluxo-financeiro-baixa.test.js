/**
 * Testes de fluxo — baixa financeira (lote 1).
 *
 * Cobre `server/modules/financeiro/service.js` com o repositório em
 * memória: o `registrarRecebimento` fake reproduz o contrato do
 * repositório real (só RECEITA, baixa total, idempotente — um título,
 * um recebimento). Sem banco.
 *
 * Regras cobertas:
 * - `resolveStatus` nunca marca PAGO por entrega/conclusão (cobertura
 *   adicional à de `financeiro-foundation.test.js`);
 * - o título a receber nasce PENDENTE e só vira PAGO por recebimento
 *   registrado (`registrarRecebimento` / `processaBaixaReceber`);
 * - `syncReceivableFromOrder` preserva título já PAGO (nunca rebaixa);
 * - `create`/`update` não mintam PAGO por string de status;
 * - `processaBaixaReceber` (contrato do listener `pedido_pago`) é
 *   idempotente e não faz nada destrutivo sem recebível.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { beforeEach, afterEach } = require("node:test");
const FinanceiroService = require("../server/modules/financeiro/service");
const FinanceiroRepository = require("../server/modules/financeiro/repository");
const { patchAll } = require("./fluxo-fakes");

const user = { id: 7, company_id: 1 };

let restores;
let titulos;
let recebimentos;
let updateCalls;
let createCalls;
let nextId;

function tituloFake(overrides = {}) {
  return {
    id: nextId++,
    type: "RECEITA",
    amount: 100,
    status: "PENDENTE",
    description: "Pedido #10 - Maria",
    payment_method: "PIX",
    task_id: 10,
    due_date: new Date("2999-01-01"),
    category: "Vendas",
    reference_type: "pedido",
    reference_id: 10,
    paid_at: null,
    company_id: 1,
    ...overrides,
  };
}

beforeEach(() => {
  titulos = new Map();
  recebimentos = [];
  updateCalls = [];
  createCalls = [];
  nextId = 100;

  restores = [
    patchAll(FinanceiroRepository, {
      findByReference: async (referenceType, referenceId) =>
        [...titulos.values()].find(
          (t) =>
            t.reference_type === referenceType &&
            Number(t.reference_id) === Number(referenceId),
        ) || null,

      find: async (id) => titulos.get(Number(id)) || null,

      create: async (data) => {
        const titulo = tituloFake({ ...data, id: nextId++ });
        titulos.set(titulo.id, titulo);
        createCalls.push(titulo);
        return { ...titulo };
      },

      update: async (id, data) => {
        const titulo = titulos.get(Number(id));
        if (!titulo) return null;
        updateCalls.push({ id: Number(id), data });
        Object.assign(titulo, data);
        return { ...titulo };
      },

      // Reproduz o contrato do repositório real: só RECEITA, baixa
      // total, idempotente (um título, um recebimento).
      registrarRecebimento: async ({
        financialRecordId,
        companyId,
        forma_pagamento = "",
        origem = "manual",
        observacao = null,
      }) => {
        const titulo = titulos.get(Number(financialRecordId));
        if (!titulo) {
          throw Object.assign(new Error("Lançamento não encontrado."), {
            statusCode: 404,
          });
        }
        if (titulo.type !== "RECEITA") {
          throw Object.assign(
            new Error("Somente títulos a receber podem ter baixa."),
            { statusCode: 400 },
          );
        }
        const existente = recebimentos.find(
          (r) => r.financial_record_id === Number(financialRecordId),
        );
        if (existente) return { recebimento: { ...existente }, titulo: { ...titulo } };

        const recebimento = {
          id: recebimentos.length + 1,
          financial_record_id: Number(financialRecordId),
          company_id: companyId,
          valor: titulo.amount,
          forma_pagamento: forma_pagamento || titulo.payment_method || "",
          origem,
          observacao,
          recebido_em: new Date(),
        };
        recebimentos.push(recebimento);
        titulo.status = "PAGO";
        titulo.paid_at = new Date();
        return { recebimento: { ...recebimento }, titulo: { ...titulo } };
      },
    }),
  ];
});

afterEach(() => {
  while (restores.length) restores.pop()();
});

test("syncReceivableFromOrder cria o título PENDENTE mesmo com Pago/Entregue/Concluído", async () => {
  for (const statusPagamento of ["Pago", "Entregue", "Concluído"]) {
    titulos.clear();
    createCalls.length = 0;
    const titulo = await FinanceiroService.syncReceivableFromOrder(
      {
        id: 10,
        valor_total: 250,
        cliente: "Ana",
        status_pagamento: statusPagamento,
        due_date: new Date("2999-01-01"),
      },
      1,
    );

    assert.equal(titulo.status, "PENDENTE");
    assert.equal(titulo.type, "RECEITA");
    assert.equal(titulo.amount, 250);
    assert.equal(titulo.reference_type, "pedido");
    assert.equal(titulo.reference_id, 10);
    assert.match(titulo.description, /Pedido #10/);
    assert.equal(titulo.paid_at, null);
    assert.equal(createCalls.length, 1);
  }
});

test("syncReceivableFromOrder preserva título PAGO e o paid_at original", async () => {
  const pagoEm = new Date("2026-12-01T10:00:00Z");
  const existente = tituloFake({
    id: 20,
    status: "PAGO",
    paid_at: pagoEm,
    amount: 100,
  });
  titulos.set(20, existente);

  const titulo = await FinanceiroService.syncReceivableFromOrder(
    { id: 10, valor_total: 150, cliente: "Ana", status_pagamento: "Entregue" },
    1,
  );

  // O sync encontrou o título pela referência (pedido 10): atualizou o
  // valor sem rebaixar o status nem o paid_at.
  assert.equal(titulo.status, "PAGO");
  assert.equal(titulo.amount, 150);
  assert.equal(titulo.paid_at, pagoEm);
  assert.equal(createCalls.length, 0);
  assert.equal(updateCalls.length, 1);
});

test("syncReceivableFromOrder atualiza o título PENDENTE sem criar outro", async () => {
  const existente = tituloFake({ id: 21, amount: 100, status: "PENDENTE" });
  titulos.set(21, existente);

  const titulo = await FinanceiroService.syncReceivableFromOrder(
    { id: 10, valor_total: 180, cliente: "Ana", status_pagamento: "Pendente" },
    1,
  );

  assert.equal(titulo.amount, 180);
  assert.equal(titulo.status, "PENDENTE");
  assert.equal(createCalls.length, 0);
  assert.equal(titulos.size, 1);
});

test("syncReceivableFromOrder retorna null sem valor ou sem pedido", async () => {
  assert.equal(
    await FinanceiroService.syncReceivableFromOrder(
      { id: 10, valor_total: 0 },
      1,
    ),
    null,
  );
  assert.equal(await FinanceiroService.syncReceivableFromOrder(null, 1), null);
  assert.equal(createCalls.length, 0);
});

test("create nunca nasce PAGO, mesmo com status PAGO no payload", async () => {
  const titulo = await FinanceiroService.create(user, {
    type: "RECEITA",
    amount: 100,
    status: "PAGO",
    description: "Venda",
  });

  assert.equal(titulo.status, "PENDENTE");
});

test("create valida valor maior que zero e descrição obrigatória", async () => {
  await assert.rejects(
    () => FinanceiroService.create(user, { amount: 0, description: "X" }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /maior que zero/);
      return true;
    },
  );
  await assert.rejects(
    () => FinanceiroService.create(user, { amount: 10, description: "" }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /descrição é obrigatória/i);
      return true;
    },
  );
});

test("update não vira PAGO por edição direta do status", async () => {
  const existente = tituloFake({ id: 22, status: "PENDENTE" });
  titulos.set(22, existente);

  const titulo = await FinanceiroService.update(user, 22, { status: "PAGO" });

  assert.equal(titulo.status, "PENDENTE");
  assert.equal(updateCalls[0].data.status, "PENDENTE");
});

test("markPaid registra o recebimento e retorna o título baixado", async () => {
  const existente = tituloFake({
    id: 30,
    amount: 50,
    status: "PENDENTE",
    payment_method: "PIX",
  });
  titulos.set(30, existente);

  const titulo = await FinanceiroService.markPaid(user, 30, {
    forma_pagamento: "Cartão",
  });

  assert.equal(titulo.status, "PAGO");
  assert.equal(recebimentos.length, 1);
  assert.equal(recebimentos[0].financial_record_id, 30);
  assert.equal(recebimentos[0].valor, 50);
  assert.equal(recebimentos[0].forma_pagamento, "Cartão");
  assert.equal(recebimentos[0].origem, "manual");

  // Sem forma informada, usa a do próprio título.
  const segundo = tituloFake({
    id: 31,
    amount: 70,
    status: "PENDENTE",
    payment_method: "Boleto",
  });
  titulos.set(31, segundo);
  await FinanceiroService.markPaid(user, 31);
  assert.equal(recebimentos[1].forma_pagamento, "Boleto");
});

test("markPaid de lançamento inexistente retorna 404", async () => {
  await assert.rejects(
    () => FinanceiroService.markPaid(user, 999),
    (err) => {
      assert.equal(err.statusCode, 404);
      return true;
    },
  );
});

test("processaBaixaReceber baixa o recebível do pedido e é idempotente", async () => {
  const existente = tituloFake({ id: 40, amount: 120, status: "PENDENTE" });
  titulos.set(40, existente);

  const primeira = await FinanceiroService.processaBaixaReceber({
    companyId: 1,
    pedidoId: 10,
  });
  assert.equal(primeira.titulo.status, "PAGO");
  assert.equal(primeira.recebimento.financial_record_id, 40);
  assert.equal(recebimentos.length, 1);

  const segunda = await FinanceiroService.processaBaixaReceber({
    companyId: 1,
    pedidoId: 10,
  });
  assert.equal(segunda.recebimento.id, primeira.recebimento.id);
  assert.equal(recebimentos.length, 1);
});

test("processaBaixaReceber retorna null sem pedidoId e sem recebível", async () => {
  assert.equal(await FinanceiroService.processaBaixaReceber({}), null);
  assert.equal(
    await FinanceiroService.processaBaixaReceber({ companyId: 1, pedidoId: 999 }),
    null,
  );
  assert.equal(recebimentos.length, 0);
});

test("processaBaixaReceber aceita aliases snake_case e repassa forma e origem", async () => {
  const existente = tituloFake({ id: 41, amount: 90, status: "PENDENTE" });
  titulos.set(41, existente);

  await FinanceiroService.processaBaixaReceber({
    company_id: 1,
    pedido_id: 10,
    forma_pagamento: "Boleto",
    origem: "pdv",
  });

  assert.equal(recebimentos.length, 1);
  assert.equal(recebimentos[0].forma_pagamento, "Boleto");
  assert.equal(recebimentos[0].origem, "pdv");
});

test("cancelReceivableForOrder cancela o título do pedido; sem título, null", async () => {
  const existente = tituloFake({ id: 42, status: "PENDENTE" });
  titulos.set(42, existente);

  const cancelado = await FinanceiroService.cancelReceivableForOrder(
    { id: 10 },
    1,
  );
  assert.equal(cancelado.status, "CANCELADO");

  assert.equal(
    await FinanceiroService.cancelReceivableForOrder({ id: 999 }, 1),
    null,
  );
});
