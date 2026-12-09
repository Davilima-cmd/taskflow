/**
 * Testes de fluxo — domínio de estoque (lote 1).
 *
 * Cobre as regras de `server/modules/estoque/domain.js` que o fluxo
 * pedido → reserva → saída usa: disponibilidade (físico − reservado),
 * tipos de movimento e as travas que ordenam a conversão reserva → saída.
 * Funções puras, sem banco e sem mocks.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  computeAvailable,
  applyMovement,
  isBelowMinimum,
  requiresApproval,
  TIPOS_VALIDOS,
} = require("../server/modules/estoque/domain");

test("computeAvailable: disponível = físico − reservado", () => {
  assert.equal(computeAvailable(30, 7), 23);
  assert.equal(computeAvailable(5, 5), 0);
  assert.equal(computeAvailable(0, 0), 0);
  assert.equal(computeAvailable(10.555, 0.555), 10);
});

test("applyMovement: reserva aumenta só o reservado e reduz o disponível", () => {
  const next = applyMovement({
    tipo: "reserva",
    quantidade: 4,
    quantity: 10,
    reserved_quantity: 2,
  });
  assert.equal(next.quantity, 10);
  assert.equal(next.reserved_quantity, 6);
  assert.equal(next.available_quantity, 4);
});

test("applyMovement: entrada soma ao físico; saída baixa o físico", () => {
  const entrada = applyMovement({
    tipo: "entrada",
    quantidade: 5,
    quantity: 10,
    reserved_quantity: 0,
  });
  assert.equal(entrada.quantity, 15);
  assert.equal(entrada.available_quantity, 15);

  const saida = applyMovement({
    tipo: "saida",
    quantidade: 5,
    quantity: 10,
    reserved_quantity: 2,
  });
  assert.equal(saida.quantity, 5);
  assert.equal(saida.reserved_quantity, 2);
  assert.equal(saida.available_quantity, 3);
});

test("applyMovement: cancelamento libera a reserva; devolução soma ao físico", () => {
  const cancelado = applyMovement({
    tipo: "cancelamento",
    quantidade: 4,
    quantity: 10,
    reserved_quantity: 6,
  });
  assert.equal(cancelado.quantity, 10);
  assert.equal(cancelado.reserved_quantity, 2);
  assert.equal(cancelado.available_quantity, 8);

  const devolvido = applyMovement({
    tipo: "devolucao",
    quantidade: 2,
    quantity: 10,
    reserved_quantity: 0,
  });
  assert.equal(devolvido.quantity, 12);
});

test("applyMovement: ajuste aceita delta negativo; inventário define o físico", () => {
  const ajuste = applyMovement({
    tipo: "ajuste",
    quantidade: -3,
    quantity: 10,
    reserved_quantity: 0,
  });
  assert.equal(ajuste.quantity, 7);

  const inventario = applyMovement({
    tipo: "inventario",
    quantidade: 42,
    quantity: 10,
    reserved_quantity: 0,
  });
  assert.equal(inventario.quantity, 42);
});

test("applyMovement: transferência não muda o saldo", () => {
  const next = applyMovement({
    tipo: "transferencia",
    quantidade: 5,
    quantity: 10,
    reserved_quantity: 2,
  });
  assert.equal(next.quantity, 10);
  assert.equal(next.reserved_quantity, 2);
  assert.equal(next.available_quantity, 8);
});

test("applyMovement bloqueia reserva maior que o físico", () => {
  assert.throws(
    () =>
      applyMovement({
        tipo: "reserva",
        quantidade: 6,
        quantity: 5,
        reserved_quantity: 0,
      }),
    /maior que o estoque físico/,
  );
});

test("applyMovement bloqueia saída que deixaria reservado maior que o físico", () => {
  // Físico 5, reservado 5: dar a saída ANTES de cancelar a reserva é
  // bloqueado — por isso a conversão reserva → saída do doc. saída
  // cancela a reserva antes de baixar o físico (ordem obrigatória).
  assert.throws(
    () =>
      applyMovement({
        tipo: "saida",
        quantidade: 5,
        quantity: 5,
        reserved_quantity: 5,
      }),
    /maior que o estoque físico/,
  );

  // Na ordem certa (cancelamento e depois saída) o mesmo cenário passa.
  const liberado = applyMovement({
    tipo: "cancelamento",
    quantidade: 5,
    quantity: 5,
    reserved_quantity: 5,
  });
  assert.equal(liberado.reserved_quantity, 0);
  assert.equal(liberado.available_quantity, 5);

  const baixado = applyMovement({
    tipo: "saida",
    quantidade: 5,
    quantity: liberado.quantity,
    reserved_quantity: liberado.reserved_quantity,
  });
  assert.equal(baixado.quantity, 0);
  assert.equal(baixado.reserved_quantity, 0);
  assert.equal(baixado.available_quantity, 0);
});

test("applyMovement bloqueia físico negativo e reservado negativo", () => {
  assert.throws(
    () =>
      applyMovement({
        tipo: "saida",
        quantidade: 11,
        quantity: 10,
        reserved_quantity: 0,
      }),
    /físico ficaria negativo/,
  );
  assert.throws(
    () =>
      applyMovement({
        tipo: "cancelamento",
        quantidade: 3,
        quantity: 10,
        reserved_quantity: 2,
      }),
    /reservado ficaria negativo/,
  );
});

test("applyMovement rejeita tipo inválido, quantidade zero e negativa fora do ajuste", () => {
  assert.throws(
    () =>
      applyMovement({
        tipo: "sumico",
        quantidade: 1,
        quantity: 10,
        reserved_quantity: 0,
      }),
    /Tipo de movimento inválido/,
  );
  assert.throws(
    () =>
      applyMovement({
        tipo: "entrada",
        quantidade: 0,
        quantity: 10,
        reserved_quantity: 0,
      }),
    /diferente de zero/,
  );
  assert.throws(
    () =>
      applyMovement({
        tipo: "saida",
        quantidade: -2,
        quantity: 10,
        reserved_quantity: 0,
      }),
    /Quantidade negativa não é aceita/,
  );
});

test("isBelowMinimum e requiresApproval", () => {
  assert.equal(isBelowMinimum(2, 5), true);
  assert.equal(isBelowMinimum(5, 5), false);
  assert.equal(isBelowMinimum(0, 0), false);
  assert.equal(requiresApproval("ajuste"), true);
  assert.equal(requiresApproval("inventario"), true);
  assert.equal(requiresApproval("reserva"), false);
  assert.equal(requiresApproval("saida"), false);
});

test("TIPOS_VALIDOS contém os tipos usados pelo fluxo ligado no lote 1", () => {
  for (const tipo of ["entrada", "saida", "reserva", "cancelamento"]) {
    assert.ok(TIPOS_VALIDOS.includes(tipo), `falta o tipo ${tipo}`);
  }
});
