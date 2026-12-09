/**
 * Permissões por usuário (Passo 6 do plano de realinhamento).
 *
 * Modelo (ideia original, módulo Integração):
 * - O cargo continua existindo como um PACOTE pré-preenchido de permissões
 *   (`ROLE_PERMISSIONS`) — é o ponto de partida, não a única fonte.
 * - O painel de controle (`client/src/pages/UserControl.jsx`) grava o
 *   conjunto efetivo do usuário em `usuario_permissoes` (migration 009) e
 *   marca `users.permissoes_personalizadas = 1`.
 * - Sem permissões explícitas (`permissoes_personalizadas = 0`), vale o
 *   pacote do cargo — comportamento preservado para todos os usuários
 *   existentes. Com o flag ligado, vale EXATAMENTE o conjunto gravado
 *   (pode ampliar, reduzir ou zerar o pacote do cargo). Para voltar a
 *   seguir o cargo, basta aplicar o pacote no painel e salvar — o
 *   conjunto gravado passa a ser igual ao do cargo.
 *
 * Este módulo é PURO (sem dependências): pode ser exigido pelos testes de
 * fluxo do CI, onde `express`/`bcrypt` não estão instalados na raiz.
 * O middleware `requirePermission` vive aqui e é reexportado por
 * `server/middleware/requireAuth.js` para não quebrar os imports atuais.
 *
 * Códigos de permissão seguem o padrão `<modulo>.<recurso>.<acao>`.
 * O catálogo abaixo é a fonte da verdade do painel; a tabela `permissoes`
 * (migration 009) é semeada com estes mesmos códigos.
 *
 * Fora do catálogo, de propósito: `financeiro.*`. As rotas do financeiro
 * ainda não têm `requirePermission` (Passo 5, em paralelo) — semear o
 * código sem enforcement faria o painel prometer algo que não é cumprido.
 * Os códigos do financeiro entram no catálogo quando o enforcement chegar
 * (reconciliação do coordenador).
 */

const ROLE_PERMISSIONS = {
  ADMIN: [
    "*",
    "integracao.cliente.visualizar",
    "integracao.cliente.criar",
    "integracao.cliente.remover",
    "integracao.grupo.visualizar",
    "integracao.grupo.criar",
    "integracao.fornecedor.visualizar",
    "integracao.fornecedor.criar",
    "integracao.fornecedor.editar",
    "integracao.fornecedor.remover",
    "integracao.usuario.visualizar",
    "integracao.usuario.gerenciar",
    "integracao.permissoes.gerenciar",
    "pedidos.visualizar",
    "pedidos.criar",
    "pedidos.editar",
    "pedidos.mover",
    "pedidos.remover",
    "estoque.produto.visualizar",
    "estoque.produto.criar",
    "estoque.produto.editar",
    "estoque.produto.remover",
    "estoque.armazem.visualizar",
    "estoque.armazem.criar",
    "estoque.saldo.visualizar",
    "estoque.movimento.criar",
    "faturamento.visualizar",
    "faturamento.criar",
    "faturamento.editar",
    "faturamento.remover",
    "compras.visualizar",
    "compras.criar",
    "compras.editar",
    "compras.remover",
    "compras.aprovar",
    "compras.rejeitar",
    "compras.receber",
    "industria.visualizar",
    "industria.criar",
    "industria.editar",
    "industria.remover",
  ],
  // GERENTE existia como cargo referenciado em integracao/routes.js
  // (requireRole(["ADMIN", "GERENTE"]) no delete de cliente) mas não
  // existia no mapa — na prática, só ADMIN excluía cliente. Pacote:
  // gerencia a operação (clientes, fornecedores, pedidos) sem mexer em
  // usuários/permissões, sem excluir pedidos e sem financeiro.
  GERENTE: [
    "integracao.cliente.visualizar",
    "integracao.cliente.criar",
    "integracao.cliente.remover",
    "integracao.grupo.visualizar",
    "integracao.grupo.criar",
    "integracao.fornecedor.visualizar",
    "integracao.fornecedor.criar",
    "integracao.fornecedor.editar",
    "integracao.usuario.visualizar",
    "pedidos.visualizar",
    "pedidos.criar",
    "pedidos.editar",
    "pedidos.mover",
    "estoque.produto.visualizar",
    "estoque.armazem.visualizar",
    "estoque.saldo.visualizar",
    "faturamento.visualizar",
    "compras.visualizar",
  ],
  VENDEDOR: [
    "integracao.cliente.visualizar",
    "integracao.cliente.criar",
    "integracao.grupo.visualizar",
    "pedidos.visualizar",
    "pedidos.criar",
    "pedidos.editar",
    "pedidos.mover",
  ],
  COMPRADOR: [
    "integracao.grupo.visualizar",
    "integracao.fornecedor.visualizar",
    "integracao.fornecedor.criar",
    "integracao.fornecedor.editar",
    "estoque.produto.visualizar",
    "estoque.armazem.visualizar",
    "compras.visualizar",
    "compras.criar",
    "compras.editar",
    "industria.visualizar",
    "pedidos.visualizar",
  ],
  FINANCEIRO: [
    "integracao.cliente.visualizar",
    "integracao.fornecedor.visualizar",
    "integracao.fornecedor.criar",
    "integracao.fornecedor.editar",
    "faturamento.visualizar",
    "faturamento.criar",
    "faturamento.editar",
    "faturamento.remover",
    "compras.visualizar",
    "pedidos.visualizar",
  ],
  ESTOQUISTA: [
    "estoque.produto.visualizar",
    "estoque.produto.editar",
    "estoque.armazem.visualizar",
    "estoque.saldo.visualizar",
    "estoque.movimento.criar",
    "industria.visualizar",
    "industria.criar",
    "industria.editar",
    "pedidos.visualizar",
  ],
};

const PERMISSION_CATALOG = [
  {
    modulo: "integracao",
    titulo: "Integração",
    itens: [
      { codigo: "integracao.cliente.visualizar", descricao: "Ver clientes" },
      { codigo: "integracao.cliente.criar", descricao: "Criar e editar clientes" },
      { codigo: "integracao.cliente.remover", descricao: "Excluir clientes" },
      { codigo: "integracao.grupo.visualizar", descricao: "Ver grupos de clientes" },
      { codigo: "integracao.grupo.criar", descricao: "Criar grupos de clientes" },
      { codigo: "integracao.fornecedor.visualizar", descricao: "Ver fornecedores" },
      { codigo: "integracao.fornecedor.criar", descricao: "Criar fornecedores" },
      { codigo: "integracao.fornecedor.editar", descricao: "Editar fornecedores" },
      { codigo: "integracao.fornecedor.remover", descricao: "Excluir fornecedores" },
      { codigo: "integracao.usuario.visualizar", descricao: "Ver usuários" },
      { codigo: "integracao.usuario.gerenciar", descricao: "Criar, editar e excluir usuários" },
      { codigo: "integracao.permissoes.gerenciar", descricao: "Gerenciar permissões por usuário" },
    ],
  },
  {
    modulo: "pedidos",
    titulo: "Pedidos",
    itens: [
      { codigo: "pedidos.visualizar", descricao: "Ver pedidos e o kanban" },
      { codigo: "pedidos.criar", descricao: "Criar pedidos" },
      { codigo: "pedidos.editar", descricao: "Editar pedidos e subtarefas" },
      { codigo: "pedidos.mover", descricao: "Mover pedidos entre colunas" },
      { codigo: "pedidos.remover", descricao: "Excluir pedidos" },
    ],
  },
  {
    modulo: "estoque",
    titulo: "Estoque",
    itens: [
      { codigo: "estoque.produto.visualizar", descricao: "Ver produtos" },
      { codigo: "estoque.produto.criar", descricao: "Criar produtos" },
      { codigo: "estoque.produto.editar", descricao: "Editar produtos" },
      { codigo: "estoque.produto.remover", descricao: "Excluir produtos" },
      { codigo: "estoque.armazem.visualizar", descricao: "Ver armazéns" },
      { codigo: "estoque.armazem.criar", descricao: "Criar armazéns" },
      { codigo: "estoque.saldo.visualizar", descricao: "Ver saldos e movimentos" },
      { codigo: "estoque.movimento.criar", descricao: "Registrar movimentos de estoque" },
    ],
  },
  {
    modulo: "faturamento",
    titulo: "Faturamento",
    itens: [
      { codigo: "faturamento.visualizar", descricao: "Ver faturamentos" },
      { codigo: "faturamento.criar", descricao: "Criar faturamentos" },
      { codigo: "faturamento.editar", descricao: "Editar faturamentos" },
      { codigo: "faturamento.remover", descricao: "Excluir faturamentos" },
    ],
  },
  {
    modulo: "compras",
    titulo: "Compras",
    itens: [
      { codigo: "compras.visualizar", descricao: "Ver compras" },
      { codigo: "compras.criar", descricao: "Criar compras" },
      { codigo: "compras.editar", descricao: "Editar compras" },
      { codigo: "compras.remover", descricao: "Excluir compras" },
      { codigo: "compras.aprovar", descricao: "Aprovar compras" },
      { codigo: "compras.rejeitar", descricao: "Rejeitar compras" },
      { codigo: "compras.receber", descricao: "Receber compras" },
    ],
  },
  {
    modulo: "industria",
    titulo: "Indústria",
    itens: [
      { codigo: "industria.visualizar", descricao: "Ver fichas, ordens e planejamento" },
      { codigo: "industria.criar", descricao: "Criar fichas e ordens" },
      { codigo: "industria.editar", descricao: "Editar ordens (iniciar/cancelar)" },
      { codigo: "industria.remover", descricao: "Excluir fichas" },
    ],
  },
];

function getPermissionsForRole(role) {
  const normalizedRole = String(role || "USER").toUpperCase();
  return [...(ROLE_PERMISSIONS[normalizedRole] || [])];
}

/** Todos os códigos do catálogo, na ordem de exibição do painel. */
function getAllPermissionCodes() {
  const codes = [];
  for (const group of PERMISSION_CATALOG) {
    for (const item of group.itens) codes.push(item.codigo);
  }
  return codes;
}

function isValidPermission(codigo) {
  return getAllPermissionCodes().includes(String(codigo || "").trim());
}

/**
 * Normaliza a lista de permissões vinda do painel (PUT).
 * Devolve `{ valid, invalid }`: `valid` sem duplicatas, na ordem do
 * catálogo; `invalid` com os códigos desconhecidos (o endpoint rejeita
 * a requisição quando não está vazio).
 */
function normalizePermissionList(codigos) {
  const seen = new Set();
  const valid = [];
  const invalid = [];
  const list = Array.isArray(codigos) ? codigos : [];
  for (const raw of list) {
    const codigo = String(raw || "").trim();
    if (!codigo || seen.has(codigo)) continue;
    seen.add(codigo);
    if (isValidPermission(codigo)) valid.push(codigo);
    else invalid.push(codigo);
  }
  const order = new Map(getAllPermissionCodes().map((code, i) => [code, i]));
  valid.sort((a, b) => order.get(a) - order.get(b));
  return { valid, invalid };
}

/**
 * Permissões efetivas de um usuário (o que vai para o JWT).
 *
 * - `permissoes_personalizadas` ligado + lista explícita: vale EXATAMENTE
 *   a lista gravada (pode ampliar, reduzir ou zerar o pacote do cargo).
 * - Sem flag (usuário nunca configurado no painel): pacote do cargo.
 * - `permissions` ausente/inválido: pacote do cargo (mesmo comportamento
 *   do `generateToken` antigo).
 */
function resolveEffectivePermissions(user = {}) {
  const explicit = Array.isArray(user.permissions) ? user.permissions : null;
  if (user.permissoes_personalizadas && explicit) {
    return [...new Set(explicit.map((p) => String(p || "").trim()).filter(Boolean))];
  }
  return getPermissionsForRole(user.role);
}

/**
 * Agrupa linhas da tabela `permissoes` no formato do catálogo, para o
 * endpoint `GET /permissoes/catalogo`. Linhas sem descrição no banco usam
 * a descrição do catálogo estático; módulos sem título conhecido usam o
 * próprio nome do módulo.
 */
function groupPermissionRows(rows = []) {
  const byModule = new Map();
  const staticByCode = new Map();
  const titleByModule = new Map();
  for (const group of PERMISSION_CATALOG) {
    titleByModule.set(group.modulo, group.titulo);
    for (const item of group.itens) staticByCode.set(item.codigo, item);
  }
  for (const row of rows || []) {
    const codigo = String(row.codigo || "").trim();
    if (!codigo) continue;
    const modulo = String(row.modulo || codigo.split(".")[0] || "outros").trim();
    const descricao =
      String(row.descricao || "").trim() ||
      (staticByCode.get(codigo) || {}).descricao ||
      codigo;
    if (!byModule.has(modulo)) byModule.set(modulo, []);
    byModule.get(modulo).push({ codigo, descricao });
  }
  const grouped = [];
  for (const [modulo, itens] of byModule.entries()) {
    grouped.push({
      modulo,
      titulo: titleByModule.get(modulo) || modulo,
      itens,
    });
  }
  // Mesma ordem de módulos do catálogo estático; módulos novos por último.
  const order = new Map(PERMISSION_CATALOG.map((g, i) => [g.modulo, i]));
  grouped.sort(
    (a, b) => (order.get(a.modulo) ?? 99) - (order.get(b.modulo) ?? 99),
  );
  return grouped;
}

/**
 * Middleware de permissão (movido de `server/middleware/requireAuth.js`
 * sem mudança de comportamento; reexportado por lá).
 * ADMIN (cargo ou `is_admin`) e `"*"` liberam qualquer permissão.
 */
function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: "Usuário não autenticado." });
    }

    const explicitPermissions = new Set(
      Array.isArray(req.user.permissions) ? req.user.permissions : [],
    );
    const roleName = String(req.user.role || "").toUpperCase();
    const isAdmin = Boolean(req.user.is_admin) || roleName === "ADMIN";

    if (
      isAdmin ||
      explicitPermissions.has(permission) ||
      explicitPermissions.has("*")
    ) {
      return next();
    }

    return res
      .status(403)
      .json({ error: `Permissão necessária: ${permission}` });
  };
}

module.exports = {
  ROLE_PERMISSIONS,
  PERMISSION_CATALOG,
  getPermissionsForRole,
  getAllPermissionCodes,
  isValidPermission,
  normalizePermissionList,
  resolveEffectivePermissions,
  groupPermissionRows,
  requirePermission,
};
