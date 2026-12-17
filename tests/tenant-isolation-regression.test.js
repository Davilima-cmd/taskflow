const test = require('node:test');
const assert = require('node:assert/strict');
const {
  toPositiveInt,
  resolveCompanyId,
  resolveTenantScope,
  requireTenantScope,
  requireCompanyId,
} = require('../server/utils/tenant');

test('IDs de empresa aceitam apenas inteiros decimais positivos seguros', () => {
  assert.equal(toPositiveInt(42), 42);
  assert.equal(toPositiveInt('0042'), 42);
  for (const input of [undefined, null, '', 0, -5, 1.5, '1.5', '12abc',
    '1e2', '0x10', 'Infinity', '9007199254740993', {}, []]) {
    assert.equal(toPositiveInt(input), null, `ID inválido aceito: ${String(input)}`);
  }
});

test('empresa do usuário prevalece sobre empresa enviada pelo cliente', () => {
  const user = { id: 8, role: 'VENDEDOR', company_id: 12 };
  assert.equal(resolveCompanyId(user), 12);
  assert.equal(resolveTenantScope(user, 99), 12);
  assert.equal(requireTenantScope(user, '99'), 12);
});

test('ADMIN vinculado a uma empresa não seleciona outro tenant pelo request', () => {
  const admin = { role: 'ADMIN', is_admin: true, company_id: 3 };
  assert.equal(resolveTenantScope(admin, 8), 3);
  assert.equal(requireTenantScope(admin, 8), 3);
});

test('usuário comum sem empresa falha fechado', () => {
  const withoutCompany = { id: 9, role: 'VENDEDOR' };
  assert.throws(() => resolveTenantScope(withoutCompany, 999), { statusCode: 403 });
  assert.throws(() => requireTenantScope(withoutCompany), { statusCode: 403 });
  assert.throws(() => requireCompanyId('3abc'), { statusCode: 403 });
});

test('ADMIN não vinculado exige empresa explícita para rotas de negócio', () => {
  const platformAdmin = { id: 1, role: 'ADMIN' };
  assert.equal(requireTenantScope(platformAdmin, '9'), 9);
  assert.throws(() => requireTenantScope(platformAdmin), { statusCode: 403 });
  assert.throws(() => requireTenantScope(platformAdmin, '9anything'), { statusCode: 403 });
});
