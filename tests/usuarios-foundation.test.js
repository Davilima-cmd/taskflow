const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeUsuarioPayload,
  buildResumoUsuarios,
} = require("../server/modules/usuarios/service");

test("normalizeUsuarioPayload preserves user identity and access flags", () => {
  const result = normalizeUsuarioPayload({
    name: "  Ana Paula ",
    email: " ANA@EXAMPLE.COM ",
    role: "admin",
    is_admin: "0",
    phone: " 11999999999 ",
  });

  assert.equal(result.name, "Ana Paula");
  assert.equal(result.email, "ana@example.com");
  assert.equal(result.role, "ADMIN");
  assert.equal(result.is_admin, 0);
  assert.equal(result.phone, "11999999999");
});

test("buildResumoUsuarios aggregates user totals by status", () => {
  const summary = buildResumoUsuarios({
    total: 24,
    ativos: 18,
    suspensos: 4,
    admins: 3,
  });

  assert.equal(summary.total, 24);
  assert.equal(summary.ativos, 18);
  assert.equal(summary.suspensos, 4);
  assert.equal(summary.admins, 3);
  assert.equal(summary.disponiveis, 18);
});
