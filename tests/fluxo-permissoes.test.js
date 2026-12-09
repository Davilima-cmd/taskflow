/**
 * Testes de fluxo — permissões por usuário (Passo 6 do plano).
 *
 * Cobre `server/utils/permissoes.js` (módulo puro, sem dependências) e o
 * middleware `requirePermission`:
 * - pacotes por cargo (inclui o GERENTE, que era referenciado mas não
 *   existia no mapa, e as permissões novas pedidos.* / fornecedor.*);
 * - resolução das permissões efetivas: sem configuração explícita vale o
 *   pacote do cargo; com `permissoes_personalizadas` vale exatamente o
 *   conjunto gravado no painel;
 * - o token leva as permissões do usuário (round-trip com jsonwebtoken);
 * - o middleware bloqueia sem a permissão e libera com ela (ou ADMIN/"*");
 * - o catálogo é consistente: todo código de pacote existe no catálogo,
 *   e o seed da migration 009 contém todos os códigos do catálogo.
 *
 * Nota de escopo: o CI (`npm ci` na raiz) não instala `express` nem
 * `bcrypt`, então estes testes NÃO sobem o router nem exigem
 * `server/routes/auth.js` — a fiação das rotas é verificada por leitura
 * estática em `fluxo-permissoes-rotas.test.js`, e o middleware é
 * exercitado de verdade aqui.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const jwt = require("jsonwebtoken");
const {
  ROLE_PERMISSIONS,
  PERMISSION_CATALOG,
  getPermissionsForRole,
  getAllPermissionCodes,
  isValidPermission,
  normalizePermissionList,
  resolveEffectivePermissions,
  groupPermissionRows,
  requirePermission,
} = require("../server/utils/permissoes");

const TEST_SECRET = "segredo-de-teste-permissoes";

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

function runMiddleware(middleware, user) {
  const req = { user };
  const res = fakeRes();
  let nextCalled = false;
  middleware(req, res, () => {
    nextCalled = true;
  });
  return { req, res, nextCalled };
}

test("pacotes por cargo: ADMIN tem '*' e VENDEDOR não remove pedido", () => {
  assert.ok(getPermissionsForRole("ADMIN").includes("*"));
  assert.ok(getPermissionsForRole("ADMIN").includes("pedidos.remover"));
  assert.ok(getPermissionsForRole("ADMIN").includes("industria.remover"));

  const vendedor = getPermissionsForRole("VENDEDOR");
  assert.ok(vendedor.includes("pedidos.visualizar"));
  assert.ok(vendedor.includes("pedidos.criar"));
  assert.ok(vendedor.includes("pedidos.editar"));
  assert.ok(vendedor.includes("pedidos.mover"));
  assert.ok(!vendedor.includes("pedidos.remover"));
  assert.ok(!vendedor.includes("integracao.permissoes.gerenciar"));
});

test("pacotes por cargo: GERENTE existe e pode excluir cliente", () => {
  // Antes do Passo 6, GERENTE era referenciado em integracao/routes.js
  // (requireRole(["ADMIN", "GERENTE"])) mas não existia no mapa — só
  // ADMIN excluía cliente na prática.
  const gerente = getPermissionsForRole("GERENTE");
  assert.ok(gerente.length > 0);
  assert.ok(gerente.includes("integracao.cliente.remover"));
  assert.ok(gerente.includes("pedidos.visualizar"));
  assert.ok(gerente.includes("pedidos.criar"));
  assert.ok(!gerente.includes("integracao.permissoes.gerenciar"));
  assert.ok(!gerente.includes("pedidos.remover"));

  // Cargo desconhecido não ganha nada (fail-closed).
  assert.deepEqual(getPermissionsForRole("DESCONHECIDO"), []);
  assert.deepEqual(getPermissionsForRole(null), []);
  assert.deepEqual(ROLE_PERMISSIONS.GERENTE, gerente);
});

test("pacotes por cargo: fornecedor e indústria nos pacotes certos", () => {
  assert.ok(getPermissionsForRole("COMPRADOR").includes("integracao.fornecedor.criar"));
  assert.ok(getPermissionsForRole("COMPRADOR").includes("integracao.fornecedor.editar"));
  assert.ok(!getPermissionsForRole("COMPRADOR").includes("integracao.fornecedor.remover"));
  assert.ok(getPermissionsForRole("FINANCEIRO").includes("integracao.fornecedor.visualizar"));
  assert.ok(getPermissionsForRole("ESTOQUISTA").includes("industria.criar"));
  assert.ok(getPermissionsForRole("ESTOQUISTA").includes("industria.editar"));
  assert.ok(!getPermissionsForRole("ESTOQUISTA").includes("industria.remover"));
});

test("resolveEffectivePermissions: sem configuração explícita vale o pacote do cargo", () => {
  assert.deepEqual(resolveEffectivePermissions({ role: "VENDEDOR" }), getPermissionsForRole("VENDEDOR"));
  assert.deepEqual(
    resolveEffectivePermissions({
      role: "VENDEDOR",
      permissions: ["estoque.produto.visualizar"],
      permissoes_personalizadas: false,
    }),
    getPermissionsForRole("VENDEDOR"),
  );
  // generateToken antigo: user.permissions ausente -> pacote do cargo.
  assert.deepEqual(resolveEffectivePermissions({}), []);
});

test("resolveEffectivePermissions: com personalizadas vale exatamente o conjunto gravado", () => {
  // O painel pode ampliar o cargo...
  assert.deepEqual(
    resolveEffectivePermissions({
      role: "VENDEDOR",
      permissions: ["pedidos.visualizar", "estoque.produto.visualizar"],
      permissoes_personalizadas: true,
    }),
    ["pedidos.visualizar", "estoque.produto.visualizar"],
  );
  // ...reduzir (tirar algo do pacote)...
  assert.deepEqual(
    resolveEffectivePermissions({
      role: "VENDEDOR",
      permissions: ["pedidos.visualizar"],
      permissoes_personalizadas: true,
    }),
    ["pedidos.visualizar"],
  );
  // ...ou zerar.
  assert.deepEqual(
    resolveEffectivePermissions({
      role: "VENDEDOR",
      permissions: [],
      permissoes_personalizadas: true,
    }),
    [],
  );
});

test("token leva as permissões do usuário (não só as do cargo)", () => {
  const explicit = ["pedidos.visualizar", "estoque.produto.visualizar"];
  const payload = {
    id: 7,
    role: "VENDEDOR",
    permissions: resolveEffectivePermissions({
      role: "VENDEDOR",
      permissions: explicit,
      permissoes_personalizadas: true,
    }),
  };
  const token = jwt.sign(payload, TEST_SECRET, { expiresIn: "7d" });
  const decoded = jwt.verify(token, TEST_SECRET);
  assert.deepEqual(decoded.permissions, explicit);
  assert.ok(!decoded.permissions.includes("pedidos.criar"));

  // Sem configuração explícita, o token leva o pacote do cargo.
  const fallback = {
    id: 8,
    role: "VENDEDOR",
    permissions: resolveEffectivePermissions({ role: "VENDEDOR" }),
  };
  const decodedFallback = jwt.verify(
    jwt.sign(fallback, TEST_SECRET),
    TEST_SECRET,
  );
  assert.deepEqual(decodedFallback.permissions, getPermissionsForRole("VENDEDOR"));
});

test("requirePermission: bloqueia sem a permissão e libera com ela", () => {
  const canCreateOrder = requirePermission("pedidos.criar");

  const blocked = runMiddleware(canCreateOrder, {
    id: 1,
    role: "VENDEDOR",
    permissions: ["pedidos.visualizar"],
  });
  assert.equal(blocked.nextCalled, false);
  assert.equal(blocked.res.statusCode, 403);
  assert.match(blocked.res.body.error, /pedidos\.criar/);

  const allowed = runMiddleware(canCreateOrder, {
    id: 2,
    role: "VENDEDOR",
    permissions: ["pedidos.visualizar", "pedidos.criar"],
  });
  assert.equal(allowed.nextCalled, true);
});

test("requirePermission: ADMIN e '*' liberam sem permissão explícita; sem usuário dá 401", () => {
  const canRemove = requirePermission("pedidos.remover");

  const admin = runMiddleware(canRemove, {
    id: 1,
    role: "ADMIN",
    is_admin: true,
    permissions: [],
  });
  assert.equal(admin.nextCalled, true);

  const star = runMiddleware(canRemove, {
    id: 2,
    role: "ADMIN",
    permissions: ["*"],
  });
  assert.equal(star.nextCalled, true);

  // Cargo ADMIN no token também libera mesmo sem is_admin no req.user.
  const adminByRole = runMiddleware(canRemove, {
    id: 3,
    role: "admin",
    permissions: [],
  });
  assert.equal(adminByRole.nextCalled, true);

  const noUser = runMiddleware(canRemove, null);
  assert.equal(noUser.nextCalled, false);
  assert.equal(noUser.res.statusCode, 401);
});

test("normalizePermissionList: valida, remove duplicata e ordena pelo catálogo", () => {
  const { valid, invalid } = normalizePermissionList([
    "pedidos.criar",
    "pedidos.criar",
    "  pedidos.visualizar  ",
    "permissao.inexistente",
    "",
    null,
  ]);
  assert.deepEqual(valid, ["pedidos.visualizar", "pedidos.criar"]);
  assert.deepEqual(invalid, ["permissao.inexistente"]);

  assert.deepEqual(normalizePermissionList([]), { valid: [], invalid: [] });
  assert.deepEqual(normalizePermissionList("pedidos.criar"), {
    valid: [],
    invalid: [],
  });
  assert.ok(isValidPermission("integracao.permissoes.gerenciar"));
  assert.ok(!isValidPermission("financeiro.visualizar"));
});

test("catálogo: todo código de pacote existe no catálogo; financeiro fica fora", () => {
  const catalogCodes = new Set(getAllPermissionCodes());
  assert.ok(catalogCodes.size > 0);
  for (const [role, permissions] of Object.entries(ROLE_PERMISSIONS)) {
    for (const code of permissions) {
      if (code === "*") continue;
      assert.ok(
        catalogCodes.has(code),
        `${role} usa ${code}, que não está no catálogo`,
      );
    }
  }

  // financeiro.* fica fora de propósito: as rotas do financeiro ainda não
  // têm requirePermission (Passo 5) — o painel não pode prometer o que
  // não é cumprido.
  assert.ok(![...catalogCodes].some((c) => c.startsWith("financeiro.")));
  // Sem duplicatas no catálogo.
  assert.equal(catalogCodes.size, getAllPermissionCodes().length);
  // Cada grupo tem título e itens com código + descrição.
  for (const group of PERMISSION_CATALOG) {
    assert.ok(group.modulo && group.titulo);
    assert.ok(group.itens.length > 0);
    for (const item of group.itens) {
      assert.ok(item.codigo.startsWith(`${group.modulo}.`));
      assert.ok(item.descricao);
    }
  }
});

test("groupPermissionRows: agrupa linhas do banco no formato do painel", () => {
  const grouped = groupPermissionRows([
    { codigo: "pedidos.criar", modulo: "pedidos", descricao: "Criar pedidos" },
    { codigo: "pedidos.visualizar", modulo: "pedidos", descricao: "" },
    { codigo: "estoque.produto.visualizar", modulo: "estoque", descricao: null },
  ]);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].modulo, "pedidos");
  assert.equal(grouped[0].titulo, "Pedidos");
  assert.deepEqual(
    grouped[0].itens.map((i) => i.codigo),
    ["pedidos.criar", "pedidos.visualizar"],
  );
  // Descrição vazia no banco cai para a do catálogo estático.
  assert.equal(grouped[0].itens[1].descricao, "Ver pedidos e o kanban");
  assert.equal(grouped[1].itens[0].descricao, "Ver produtos");
  assert.deepEqual(groupPermissionRows([]), []);
});

test("migration 009 semeia todos os códigos do catálogo", () => {
  const migration = fs.readFileSync(
    path.join(__dirname, "../server/database/migrations/009_permissoes.sql"),
    "utf8",
  );
  assert.match(migration, /CREATE TABLE permissoes/);
  assert.match(migration, /CREATE TABLE usuario_permissoes/);
  assert.match(migration, /permissoes_personalizadas/);
  for (const code of getAllPermissionCodes()) {
    assert.ok(
      migration.includes(`'${code}'`),
      `migration 009 não semeia ${code}`,
    );
  }
});

test("server/utils/permissoes.js é puro (sem require de runtime)", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../server/utils/permissoes.js"),
    "utf8",
  );
  assert.ok(!source.includes("require("));
});
