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
 * - fornecedor (`server/modules/integracao/routes.js`, rotas vivas);
 * - financeiro (`server/modules/financeiro/routes.js`): visualizar/
 *   criar/editar/remover/baixar + conciliação e relatórios;
 * - OMS (`server/modules/oms/routes.js`): visualizar/criar/editar/
 *   remover;
 * - login/token (`server/routes/auth.js`): carrega as permissões do
 *   usuário e expõe o painel (catálogo + GET/PUT por usuário).
 *
 * O router standalone de fornecedor
 * (`server/modules/integracao/fornecedor/routes.js`) era código morto
 * duplicado das rotas vivas de `integracao/routes.js` e foi removido na
 * reconciliação — não há mais teste para ele.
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
const financeiroRoutes = read("server/modules/financeiro/routes.js");
const omsRoutes = read("server/modules/oms/routes.js");
const authRoutes = read("server/routes/auth.js");
const requireAuth = read("server/middleware/requireAuth.js");

/**
 * Toda chamada router.<verbo>(...) do fonte precisa de uma guarda can*
 * antes do controller. O trecho de cada chamada (até o `controller.`)
 * precisa conter a guarda — aceita chamadas em várias linhas (ex.:
 * as de conciliação no financeiro), ao contrário do teste de pedidos,
 * que casa tudo numa linha só.
 */
function assertAllRoutesGuarded(source, label) {
  const calls = [...source.matchAll(/router\.(get|post|put|patch|delete)\(/g)];
  assert.ok(calls.length > 0, `${label}: nenhuma rota encontrada`);
  let unguarded = 0;
  for (const call of calls) {
    const end = source.indexOf("controller.", call.index);
    const chunk = source.slice(call.index, end === -1 ? undefined : end);
    if (!/can[A-Z][A-Za-z]*/.test(chunk)) unguarded += 1;
  }
  assert.equal(
    unguarded,
    0,
    `${label}: ${unguarded} rota(s) sem guarda de permissão`,
  );
}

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

test("financeiro: leitura, criação e edição exigem financeiro.*", () => {
  expectContains(financeiroRoutes, 'const canView = requirePermission("financeiro.visualizar");');
  expectContains(financeiroRoutes, 'const canCreate = requirePermission("financeiro.criar");');
  expectContains(financeiroRoutes, 'const canEdit = requirePermission("financeiro.editar");');
  expectContains(financeiroRoutes, 'const canRemove = requirePermission("financeiro.remover");');
  expectContains(financeiroRoutes, 'const canBaixar = requirePermission("financeiro.baixar");');
  expectContains(financeiroRoutes, 'router.get("/", canView,');
  expectContains(financeiroRoutes, 'router.get("/summary", canView,');
  expectContains(financeiroRoutes, 'router.get("/:id", canView,');
  expectContains(financeiroRoutes, 'router.post("/", canCreate, validator.validateCreate,');
  expectContains(financeiroRoutes, 'router.put("/:id", canEdit,');
  expectContains(financeiroRoutes, 'router.delete("/:id", canRemove,');
  // Baixa/cancelamento de título é `financeiro.baixar`, não edição.
  expectContains(financeiroRoutes, 'router.post("/:id/mark-paid", canBaixar,');
  expectContains(financeiroRoutes, 'router.post("/:id/cancel", canBaixar,');
  expectContains(financeiroRoutes, 'router.patch("/:id/pay", canBaixar,');
  expectContains(financeiroRoutes, 'router.patch("/:id/cancel", canBaixar,');
});

test("financeiro: conciliação e relatórios têm guardas próprias", () => {
  expectContains(
    financeiroRoutes,
    'const canViewConciliacao = requirePermission(\n  "financeiro.conciliacao.visualizar",\n);',
  );
  expectContains(
    financeiroRoutes,
    'const canImportarConciliacao = requirePermission(\n  "financeiro.conciliacao.importar",\n);',
  );
  expectContains(
    financeiroRoutes,
    'const canConfirmarConciliacao = requirePermission(\n  "financeiro.conciliacao.confirmar",\n);',
  );
  expectContains(
    financeiroRoutes,
    'const canViewRelatorios = requirePermission(\n  "financeiro.relatorios.visualizar",\n);',
  );
  expectContains(financeiroRoutes, 'router.post("/conciliacao/importar", canImportarConciliacao,');
  expectContains(financeiroRoutes, 'router.get("/conciliacao/imports", canViewConciliacao,');
  expectContains(financeiroRoutes, 'router.get("/conciliacao", canViewConciliacao,');
  expectContains(financeiroRoutes, '"/conciliacao/:linhaId/confirmar",');
  expectContains(financeiroRoutes, '"/conciliacao/:linhaId/rejeitar",');
  expectContains(financeiroRoutes, '"/conciliacao/:linhaId/reabrir",');
  expectContains(financeiroRoutes, 'router.get("/relatorios/caixa", canViewRelatorios,');
  expectContains(financeiroRoutes, 'router.get("/relatorios/inadimplencia", canViewRelatorios,');
  expectContains(financeiroRoutes, 'router.get("/relatorios/faturamento", canViewRelatorios,');
});

test("financeiro e OMS: nenhuma rota fica sem guarda de permissão", () => {
  assertAllRoutesGuarded(financeiroRoutes, "financeiro");
  assertAllRoutesGuarded(omsRoutes, "OMS");
});

test("OMS: leitura, criação, edição e remoção exigem oms.*", () => {
  expectContains(omsRoutes, 'const canView = requirePermission("oms.visualizar");');
  expectContains(omsRoutes, 'const canCreate = requirePermission("oms.criar");');
  expectContains(omsRoutes, 'const canEdit = requirePermission("oms.editar");');
  expectContains(omsRoutes, 'const canRemove = requirePermission("oms.remover");');
  expectContains(omsRoutes, 'router.get("/agenda", canView,');
  expectContains(omsRoutes, 'router.get("/monitor", canView,');
  expectContains(omsRoutes, 'router.get("/cozinha", canView,');
  expectContains(omsRoutes, 'router.get("/motorista/minha-rota", canView,');
  expectContains(omsRoutes, 'router.post("/zonas", canCreate, validateZona,');
  expectContains(omsRoutes, 'router.put("/zonas/:id", canEdit,');
  expectContains(omsRoutes, 'router.delete("/zonas/:id", canRemove,');
  expectContains(omsRoutes, 'router.post("/rotas", canCreate, validateRota,');
  expectContains(omsRoutes, 'router.post("/rotas/:id/cancelar", canEdit,');
  expectContains(omsRoutes, 'router.post("/rotas/:rotaId/separacao", canCreate,');
  expectContains(omsRoutes, '"/separacao/:id/concluir",');
  expectContains(omsRoutes, '"/separacao/:id/cancelar",');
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

// Nota: o financeiro e o OMS ficaram SEM requirePermission até a
// reconciliação (o Passo 5 e o Passo 7, em paralelo, deixaram o
// enforcement para o coordenador). A partir daqui, ambos têm guarda em
// todas as rotas — ver os testes acima.
