const { Router } = require("express");
const controller = require("./controller");
const validator = require("./validator");
const { requireAuth, requireCompany } = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);
router.use(requireCompany);

// ?? Listar e ? Registrar lan?a?amentos financeiros
router.get("/", (req, res) => controller.index(req, res));
router.get("/summary", (req, res) => controller.summary(req, res));

// ?? Conciliação bancária (Passo 5) — antes de "/:id": o Express casa na
// ordem de definição e "/conciliacao/..." seria engolido por "/:id".
// Sem requirePermission: o Passo 6 aplica o enforcement depois.
router.post("/conciliacao/importar", (req, res) => controller.importarOfx(req, res));
router.get("/conciliacao/imports", (req, res) => controller.listarImports(req, res));
router.get("/conciliacao", (req, res) => controller.listarLinhas(req, res));
router.post("/conciliacao/:linhaId/confirmar", (req, res) => controller.confirmarCasamento(req, res));
router.post("/conciliacao/:linhaId/rejeitar", (req, res) => controller.rejeitarCasamento(req, res));
router.post("/conciliacao/:linhaId/reabrir", (req, res) => controller.reabrirLinha(req, res));

// ?? Relatórios (Passo 5) — também antes de "/:id", pelo mesmo motivo.
router.get("/relatorios/caixa", (req, res) => controller.relatorioCaixa(req, res));
router.get("/relatorios/inadimplencia", (req, res) => controller.relatorioInadimplencia(req, res));
router.get("/relatorios/faturamento", (req, res) => controller.relatorioFaturamento(req, res));

router.post("/", validator.validateCreate, (req, res) =>
  controller.store(req, res),
);
router.post("/:id/mark-paid", (req, res) => controller.markPaid(req, res));
router.post("/:id/cancel", (req, res) => controller.cancel(req, res));

// ?? Detalhes, ?? edi??o e estados
router.get("/:id", (req, res) => controller.show(req, res));
router.put("/:id", (req, res) => controller.update(req, res));
router.patch("/:id/pay", (req, res) => controller.markPaid(req, res));
router.patch("/:id/cancel", (req, res) => controller.cancel(req, res));
router.delete("/:id", (req, res) => controller.destroy(req, res));

module.exports = router;
