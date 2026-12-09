/**
 * Testes de fluxo — fiação das rotas com requirePermission (Passo 6).
 *
 * Verificação por leitura estática dos arquivos de rota: o CI (`npm ci`
 * na raiz) não instala `express`, então estes testes não exigem os
 * routers — leem o fonte e conferem que cada rota carrega a guarda
 * certa. O comportamento do middleware em si (bloqueia/libera) é
 * exercitado de verdade em `fluxo-permissoes.test.js`.
 *
 * Rotas cobertas:
 * - pedidos (`server/modules/pedidos/routes.js`): visualizar/criar/
 *   editar/mover/remover conforme a ação;
 * - fornecedor (`server/modules/integracao/routes.js`, rotas vivas, e
 *   `server/modules/integracao/fornecedor/routes.js`, router standalone);
 * - login/token (`server/routes/auth.js`): carrega as permissões do
 *   usuário e expõe o painel (catálogo + GET/PUT por usuário).
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function read(rel) {
  return fs.readFileSync(path.join(__dirname, "..", rel), "utf8");
}

function expectContains(source, needle, message) {
  assert.ok(source.includes(needle), message || `esperava encontrar: ${needle}`);
}

const pedidosRoutes = read("server/modules/pedidos/routes.js");
const integracaoRoutes = read("server/modules/integracao/routes.js");
const fornecedorRoutes = read("server/modules/integracao/fornecedor/routes.js");
const authRoutes = read("server/routes/auth.js");
const requireAuth = read("server/middleware/requireAuth.js");

test("pedidos: leitura e kanban exigem pedidos.visualizar", () => {
  expectContains(pedidosRoutes, 'const canView = requirePermission("pedidos.visualizar");');
  expectContains(pedidosRoutes, 'router.get("/board", canView,');
  expectContains(pedidosRoutes, 'router.get("/", canView,');
  expectContains(pedidosRoutes, 'router.get("/:id", canView,');
  expectContains(pedidosRoutes, 'router.get("/tasks/:id", canView,');
  expectContains(pedidosRoutes, 'router.get("/:id/activities", canView,');
});

test("pedidos: criar exige pedidos.criar e vem antes do validador", () => {
  expectContains(pedidosRoutes, 'const canCreate = requirePermission("pedidos.criar");');
  expectContains(pedidosRoutes, 'router.post("/", canCreate, validator.validateCreate,');
  expectContains(pedidosRoutes, 'router.post("/tasks", canCreate, validator.validateCreate,');
});

test("pedidos: edição e subtarefas exigem pedidos.editar", () => {
  expectContains(pedidosRoutes, 'const canEdit = requirePermission("pedidos.editar");');
  expectContains(pedidosRoutes, 'router.post("/:id/subtasks", canEdit,');
  expectContains(pedidosRoutes, 'router.put("/subtasks/:subtaskId/toggle", canEdit,');
  expectContains(pedidosRoutes, 'router.delete("/subtasks/:subtaskId", canEdit,');
  expectContains(pedidosRoutes, 'router.put("/:id", canEdit,');
  expectContains(pedidosRoutes, 'router.put("/tasks/:id", canEdit,');
});

test("pedidos: mover exige pedidos.mover; excluir exige pedidos.remover", () => {
  expectContains(pedidosRoutes, 'const canMove = requirePermission("pedidos.mover");');
  expectContains(pedidosRoutes, 'router.put("/:id/move", canMove, validator.validateMove,');
  expectContains(pedidosRoutes, 'const canRemove = requirePermission("pedidos.remover");');
  expectContains(pedidosRoutes, 'router.delete("/:id", canRemove,');
  expectContains(pedidosRoutes, 'router.delete("/tasks/:id", canRemove,');
});

test("pedidos: nenhuma rota fica sem guarda de permissão", () => {
  // Toda chamada router.<verbo>(...) do arquivo tem um can* como
  // segundo argumento (a guarda vem antes do controller/validador).
  const routeCalls = pedidosRoutes.match(/router\.(get|post|put|patch|delete)\(/g) || [];
  const guardedCalls = pedidosRoutes.match(
    /router\.(get|post|put|patch|delete)\([^,]+,\s*can(View|Create|Edit|Move|Remove)/g,
  ) || [];
  assert.ok(routeCalls.length > 0);
  assert.equal(
    guardedCalls.length,
    routeCalls.length,
    `rotas sem guarda: ${routeCalls.length - guardedCalls.length} de ${routeCalls.length}`,
  );
});

test("fornecedor: rotas vivas (integracao/routes.js) exigem permissão", () => {
  expectContains(
    integracaoRoutes,
    'requirePermission("integracao.fornecedor.criar")',
  );
  expectContains(
    integracaoRoutes,
    'requirePermission("integracao.fornecedor.visualizar")',
  );
  expectContains(
    integracaoRoutes,
    'requirePermission("integracao.fornecedor.editar")',
  );
  expectContains(
    integracaoRoutes,
    'requirePermission("integracao.fornecedor.remover")',
  );
  // Cliente continua como antes (delete por cargo ADMIN/GERENTE — o
  // GERENTE agora existe no mapa, ver fluxo-permissoes.test.js).
  expectContains(integracaoRoutes, 'requireRole(["ADMIN", "GERENTE"])');
});

test("fornecedor: router standalone tem as mesmas guardas", () => {
  expectContains(
    fornecedorRoutes,
    "const canView = requirePermission('integracao.fornecedor.visualizar');",
  );
  expectContains(
    fornecedorRoutes,
    "const canCreate = requirePermission('integracao.fornecedor.criar');",
  );
  expectContains(
    fornecedorRoutes,
    "const canEdit = requirePermission('integracao.fornecedor.editar');",
  );
  expectContains(
    fornecedorRoutes,
    "const canRemove = requirePermission('integracao.fornecedor.remover');",
  );
  expectContains(fornecedorRoutes, "router.post('/', canCreate,");
  expectContains(fornecedorRoutes, "router.get('/', canView,");
  expectContains(fornecedorRoutes, "router.get('/:id', canView,");
  expectContains(fornecedorRoutes, "router.patch('/:id', canEdit,");
  expectContains(fornecedorRoutes, "router.delete('/:id', canRemove,");
});

test("auth: login carrega permissões do usuário; token usa a resolução efetiva", () => {
  expectContains(authRoutes, "loadUserPermissions(row.id)");
  expectContains(authRoutes, "resolveEffectivePermissions(user)");
  expectContains(authRoutes, "permissoes_personalizadas");
  // O mapa fixo não vive mais aqui (foi para server/utils/permissoes.js).
  assert.ok(!authRoutes.includes("const ROLE_PERMISSIONS = {"));
  expectContains(authRoutes, 'require("../utils/permissoes")');
});

test("auth: painel expõe catálogo e GET/PUT de permissões por usuário", () => {
  expectContains(authRoutes, 'router.get("/permissoes/catalogo"');
  expectContains(authRoutes, 'router.get(\n  "/users/:id/permissoes"');
  expectContains(authRoutes, 'router.put(\n  "/users/:id/permissoes"');
  expectContains(
    authRoutes,
    'requirePermission("integracao.permissoes.gerenciar")',
  );
  // Salvar substitui o conjunto em transação e liga o flag.
  expectContains(authRoutes, "DELETE FROM usuario_permissoes WHERE user_id = $1");
  expectContains(authRoutes, "INSERT INTO usuario_permissoes");
  expectContains(authRoutes, "permissoes_personalizadas = 1");
  // Códigos desconhecidos rejeitam a requisição.
  expectContains(authRoutes, "Permissões desconhecidas:");
});

test("requireAuth reexporta requirePermission do módulo puro", () => {
  expectContains(requireAuth, 'require("../utils/permissoes")');
  expectContains(requireAuth, "requirePermission,");
  assert.ok(!requireAuth.includes("function requirePermission("));
});

// Nota: o financeiro segue SEM requirePermission neste passo (Passo 5 em
// paralelo; a aplicação lá fica para a reconciliação do coordenador).
// Não há teste afirmando essa ausência: o Passo 5 pode aplicar a guarda
// a qualquer momento e um teste de ausência quebraria o CI à toa.
