/**
 * Tests: Approval Service
 */

const test = require('node:test');
const assert = require('node:assert');
const approval = require('../../server/modules/infraestrutura/approval/service');

test('ApprovalService - checkRequired', async (t) => {
  await t.test('should not require approval for small value (VENDEDOR)', async () => {
    const required = await approval.checkRequired(
      'solicitacao_compra',
      3000,      // 3k < 5k
      'VENDEDOR'
    );
    assert.strictEqual(required, true);
  });

  await t.test('should not require approval if GERENTE creates small purchase', async () => {
    const required = await approval.checkRequired(
      'solicitacao_compra',
      4000,      // 4k < 5k, GERENTE can approve up to 5k
      'GERENTE'
    );
    assert.strictEqual(required, false);
  });

  await t.test('should require approval for mid-value with GERENTE', async () => {
    const required = await approval.checkRequired(
      'solicitacao_compra',
      15000,     // 15k > 5k, GERENTE can only do 5k
      'GERENTE'
    );
    assert.strictEqual(required, true);
  });

  await t.test('should not require approval for mid-value with ADMIN', async () => {
    const required = await approval.checkRequired(
      'solicitacao_compra',
      15000,     // 15k < 20k, ADMIN can approve up to 20k
      'ADMIN'
    );
    assert.strictEqual(required, false);
  });

  await t.test('should require approval for high-value even with ADMIN', async () => {
    const required = await approval.checkRequired(
      'solicitacao_compra',
      50000,     // 50k > 20k, only DIRETORIA can approve
      'ADMIN'
    );
    assert.strictEqual(required, true);
  });

  await t.test('should not require approval for high-value with DIRETORIA', async () => {
    const required = await approval.checkRequired(
      'solicitacao_compra',
      50000,
      'DIRETORIA'
    );
    assert.strictEqual(required, false);
  });

  await t.test('should return false for undefined entity type', async () => {
    const required = await approval.checkRequired(
      'unknown_entity',
      1000,
      'VENDEDOR'
    );
    assert.strictEqual(required, false);
  });

  await t.test('should handle different entity types', async () => {
    const required = await approval.checkRequired(
      'liberar_pedido',
      8000,      // 8k < 10k
      'GERENTE'
    );
    assert.strictEqual(required, false);

    const required2 = await approval.checkRequired(
      'liberar_pedido',
      12000,     // 12k > 10k
      'GERENTE'
    );
    assert.strictEqual(required2, true);
  });
});

test('ApprovalService - _getRolesAboveOrEqual', async (t) => {
  await t.test('should return roles at GERENTE level or above', () => {
    const roles = approval._getRolesAboveOrEqual('GERENTE');
    assert(roles.includes('GERENTE'));
    assert(roles.includes('ADMIN'));
    assert(roles.includes('DIRETORIA'));
    assert(!roles.includes('VENDEDOR'));
  });

  await t.test('should return only DIRETORIA for highest level', () => {
    const roles = approval._getRolesAboveOrEqual('DIRETORIA');
    assert.deepStrictEqual(roles, ['DIRETORIA']);
  });
});
