const { Router } = require("express");
const controller = require("./controller");
const validator = require("./validator");
const {
  requireAuth,
  requireCompany,
  requirePermission,
} = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);
router.use(requireCompany);

// Financeiro — reconciliação (Passo 6 do plano): as rotas passam a exigir
// permissão (antes, qualquer usuário autenticado da empresa podia criar,
// editar, excluir e dar baixa em lançamentos — ver análise, seção 6.1).
// FINANCEIRO tem todos os códigos no pacote do cargo; GERENTE só
// visualiza (ver server/utils/permissoes.js). A baixa/cancelamento de
// título é `financeiro.baixar`: PAGO/CANCELADO só existem por baixa
// registrada, nunca por edição direta de status.
const canView = requirePermission("financeiro.visualizar");
const canCreate = requirePermission("financeiro.criar");
const canEdit = requirePermission("financeiro.editar");
const canRemove = requirePermission("financeiro.remover");
const canBaixar = requirePermission("financeiro.baixar");
const canViewConciliacao = requirePermission(
  "financeiro.conciliacao.visualizar",
);
const canImportarConciliacao = requirePermission(
  "financeiro.conciliacao.importar",
);
const canConfirmarConciliacao = requirePermission(
  "financeiro.conciliacao.confirmar",
);
const canViewRelatorios = requirePermission(
  "financeiro.relatorios.visualizar",
);

// ?? Listar e ? Registrar lan?a?amentos financeiros
router.get("/", canView, (req, res) => controller.index(req, res));
router.get("/summary", canView, (req, res) => controller.summary(req, res));

// ?? Conciliação bancária (Passo 5) — antes de "/:id": o Express casa na
// ordem de definição e "/conciliacao/..." seria engolido por "/:id".
router.post("/conciliacao/importar", canImportarConciliacao, (req, res) =>
  controller.importarOfx(req, res),
);
router.get("/conciliacao/imports", canViewConciliacao, (req, res) =>
  controller.listarImports(req, res),
);
router.get("/conciliacao", canViewConciliacao, (req, res) =>
  controller.listarLinhas(req, res),
);
router.post(
  "/conciliacao/:linhaId/confirmar",
  canConfirmarConciliacao,
  (req, res) => controller.confirmarCasamento(req, res),
);
router.post(
  "/conciliacao/:linhaId/rejeitar",
  canConfirmarConciliacao,
  (req, res) => controller.rejeitarCasamento(req, res),
);
router.post(
  "/conciliacao/:linhaId/reabrir",
  canConfirmarConciliacao,
  (req, res) => controller.reabrirLinha(req, res),
);

// ?? Relatórios (Passo 5) — também antes de "/:id", pelo mesmo motivo.
router.get("/relatorios/caixa", canViewRelatorios, (req, res) =>
  controller.relatorioCaixa(req, res),
);
router.get("/relatorios/inadimplencia", canViewRelatorios, (req, res) =>
  controller.relatorioInadimplencia(req, res),
);
router.get("/relatorios/faturamento", canViewRelatorios, (req, res) =>
  controller.relatorioFaturamento(req, res),
);

router.post("/", canCreate, validator.validateCreate, (req, res) =>
  controller.store(req, res),
);
router.post("/:id/mark-paid", canBaixar, (req, res) =>
  controller.markPaid(req, res),
);
router.post("/:id/cancel", canBaixar, (req, res) =>
  controller.cancel(req, res),
);

// ?? Detalhes, ?? edi??o e estados
router.get("/:id", canView, (req, res) => controller.show(req, res));
router.put("/:id", canEdit, (req, res) => controller.update(req, res));
router.patch("/:id/pay", canBaixar, (req, res) =>
  controller.markPaid(req, res),
);
router.patch("/:id/cancel", canBaixar, (req, res) =>
  controller.cancel(req, res),
);
router.delete("/:id", canRemove, (req, res) => controller.destroy(req, res));

module.exports = router;
