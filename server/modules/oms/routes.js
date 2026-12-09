const { Router } = require("express");
const controller = require("./controller");
const {
  validateZona,
  validateArea,
  validatePonto,
  validateVeiculo,
  validateMotorista,
  validateRota,
  validateEntrega,
  validateSeparacaoItens,
} = require("./validator");
const {
  requireAuth,
  requireCompany,
  requirePermission,
} = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);
router.use(requireCompany);

// OMS (módulo 6) — reconciliação: as rotas passam a exigir permissão
// `oms.*` (o Passo 7 deixou o enforcement para o coordenador, como o
// financeiro). ESTOQUISTA opera o OMS (visualizar/criar/editar, mesmo
// padrão da Indústria); remover é só ADMIN; GERENTE só visualiza — ver
// server/utils/permissoes.js. A rota do motorista logado
// (/motorista/minha-rota) exige `oms.visualizar`: o motorista precisa
// do cargo ESTOQUISTA (ou de permissão personalizada no painel).
const canView = requirePermission("oms.visualizar");
const canCreate = requirePermission("oms.criar");
const canEdit = requirePermission("oms.editar");
const canRemove = requirePermission("oms.remover");

// Agenda, monitor e fila da cozinha (leituras derivadas)
router.get("/agenda", canView, (req, res) => controller.agenda(req, res));
router.get("/monitor", canView, (req, res) => controller.monitor(req, res));
router.get("/cozinha", canView, (req, res) =>
  controller.filaCozinha(req, res),
);

// App do motorista — rota do usuário logado
router.get("/motorista/minha-rota", canView, (req, res) =>
  controller.minhaRota(req, res),
);

// Zonas / Áreas / Pontos
router.get("/zonas", canView, (req, res) => controller.listZonas(req, res));
router.get("/zonas/:id", canView, (req, res) =>
  controller.showZona(req, res),
);
router.post("/zonas", canCreate, validateZona, (req, res) =>
  controller.createZona(req, res),
);
router.put("/zonas/:id", canEdit, (req, res) =>
  controller.updateZona(req, res),
);
router.delete("/zonas/:id", canRemove, (req, res) =>
  controller.removeZona(req, res),
);

router.get("/zonas/:zonaId/areas", canView, (req, res) =>
  controller.listAreas(req, res),
);
router.get("/areas/:id", canView, (req, res) =>
  controller.showArea(req, res),
);
router.post("/areas", canCreate, validateArea, (req, res) =>
  controller.createArea(req, res),
);
router.put("/areas/:id", canEdit, (req, res) =>
  controller.updateArea(req, res),
);
router.delete("/areas/:id", canRemove, (req, res) =>
  controller.removeArea(req, res),
);

router.get("/pontos", canView, (req, res) => controller.listPontos(req, res));
router.get("/pontos/:id", canView, (req, res) =>
  controller.showPonto(req, res),
);
router.post("/pontos", canCreate, validatePonto, (req, res) =>
  controller.createPonto(req, res),
);
router.put("/pontos/:id", canEdit, (req, res) =>
  controller.updatePonto(req, res),
);
router.delete("/pontos/:id", canRemove, (req, res) =>
  controller.removePonto(req, res),
);

// Veículos / Motoristas
router.get("/veiculos", canView, (req, res) =>
  controller.listVeiculos(req, res),
);
router.get("/veiculos/:id", canView, (req, res) =>
  controller.showVeiculo(req, res),
);
router.post("/veiculos", canCreate, validateVeiculo, (req, res) =>
  controller.createVeiculo(req, res),
);
router.put("/veiculos/:id", canEdit, (req, res) =>
  controller.updateVeiculo(req, res),
);
router.delete("/veiculos/:id", canRemove, (req, res) =>
  controller.removeVeiculo(req, res),
);

router.get("/motoristas", canView, (req, res) =>
  controller.listMotoristas(req, res),
);
router.get("/motoristas/:id", canView, (req, res) =>
  controller.showMotorista(req, res),
);
router.post("/motoristas", canCreate, validateMotorista, (req, res) =>
  controller.createMotorista(req, res),
);
router.put("/motoristas/:id", canEdit, (req, res) =>
  controller.updateMotorista(req, res),
);
router.delete("/motoristas/:id", canRemove, (req, res) =>
  controller.removeMotorista(req, res),
);

// Rotas e expedição
router.get("/rotas", canView, (req, res) => controller.listRotas(req, res));
router.get("/rotas/:id", canView, (req, res) =>
  controller.showRota(req, res),
);
router.post("/rotas", canCreate, validateRota, (req, res) =>
  controller.createRota(req, res),
);
router.post("/rotas/:id/cancelar", canEdit, (req, res) =>
  controller.cancelarRota(req, res),
);
router.patch("/rotas/:rotaId/paradas/:paradaId", canEdit, (req, res) =>
  controller.atualizarParada(req, res),
);
router.post(
  "/rotas/:rotaId/paradas/:paradaId/entrega",
  canEdit,
  validateEntrega,
  (req, res) => controller.atualizarEntrega(req, res),
);

// Carga / Ordem de separação
router.get("/separacao", canView, (req, res) =>
  controller.listOrdensSeparacao(req, res),
);
router.get("/separacao/:id", canView, (req, res) =>
  controller.showOrdemSeparacao(req, res),
);
router.post("/rotas/:rotaId/separacao", canCreate, (req, res) =>
  controller.createOrdemSeparacao(req, res),
);
router.post("/separacao/:id/iniciar", canEdit, (req, res) =>
  controller.iniciarSeparacao(req, res),
);
router.post(
  "/separacao/:id/concluir",
  canEdit,
  validateSeparacaoItens,
  (req, res) => controller.concluirSeparacao(req, res),
);
router.post("/separacao/:id/cancelar", canEdit, (req, res) =>
  controller.cancelarSeparacao(req, res),
);

module.exports = router;
