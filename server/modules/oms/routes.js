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
} = require("../../middleware/requireAuth");

const router = Router();
router.use(requireAuth);
router.use(requireCompany);

// OMS (módulo 6) — SEM requirePermission neste lote, por decisão do plano:
// o Passo 6 (Permissões) é o dono do permissionamento; o coordenador
// aplica as guardas `oms.*` depois (ver relatório do Passo 7). Até lá,
// qualquer usuário autenticado da empresa usa o OMS — mesmo padrão das
// rotas de financeiro/pedidos antes do Passo 6.

// Agenda, monitor e fila da cozinha (leituras derivadas)
router.get("/agenda", (req, res) => controller.agenda(req, res));
router.get("/monitor", (req, res) => controller.monitor(req, res));
router.get("/cozinha", (req, res) => controller.filaCozinha(req, res));

// App do motorista — rota do usuário logado
router.get("/motorista/minha-rota", (req, res) =>
  controller.minhaRota(req, res),
);

// Zonas / Áreas / Pontos
router.get("/zonas", (req, res) => controller.listZonas(req, res));
router.get("/zonas/:id", (req, res) => controller.showZona(req, res));
router.post("/zonas", validateZona, (req, res) =>
  controller.createZona(req, res),
);
router.put("/zonas/:id", (req, res) => controller.updateZona(req, res));
router.delete("/zonas/:id", (req, res) => controller.removeZona(req, res));

router.get("/zonas/:zonaId/areas", (req, res) =>
  controller.listAreas(req, res),
);
router.get("/areas/:id", (req, res) => controller.showArea(req, res));
router.post("/areas", validateArea, (req, res) =>
  controller.createArea(req, res),
);
router.put("/areas/:id", (req, res) => controller.updateArea(req, res));
router.delete("/areas/:id", (req, res) => controller.removeArea(req, res));

router.get("/pontos", (req, res) => controller.listPontos(req, res));
router.get("/pontos/:id", (req, res) => controller.showPonto(req, res));
router.post("/pontos", validatePonto, (req, res) =>
  controller.createPonto(req, res),
);
router.put("/pontos/:id", (req, res) => controller.updatePonto(req, res));
router.delete("/pontos/:id", (req, res) => controller.removePonto(req, res));

// Veículos / Motoristas
router.get("/veiculos", (req, res) => controller.listVeiculos(req, res));
router.get("/veiculos/:id", (req, res) => controller.showVeiculo(req, res));
router.post("/veiculos", validateVeiculo, (req, res) =>
  controller.createVeiculo(req, res),
);
router.put("/veiculos/:id", (req, res) => controller.updateVeiculo(req, res));
router.delete("/veiculos/:id", (req, res) =>
  controller.removeVeiculo(req, res),
);

router.get("/motoristas", (req, res) => controller.listMotoristas(req, res));
router.get("/motoristas/:id", (req, res) =>
  controller.showMotorista(req, res),
);
router.post("/motoristas", validateMotorista, (req, res) =>
  controller.createMotorista(req, res),
);
router.put("/motoristas/:id", (req, res) =>
  controller.updateMotorista(req, res),
);
router.delete("/motoristas/:id", (req, res) =>
  controller.removeMotorista(req, res),
);

// Rotas e expedição
router.get("/rotas", (req, res) => controller.listRotas(req, res));
router.get("/rotas/:id", (req, res) => controller.showRota(req, res));
router.post("/rotas", validateRota, (req, res) =>
  controller.createRota(req, res),
);
router.post("/rotas/:id/cancelar", (req, res) =>
  controller.cancelarRota(req, res),
);
router.patch("/rotas/:rotaId/paradas/:paradaId", (req, res) =>
  controller.atualizarParada(req, res),
);
router.post(
  "/rotas/:rotaId/paradas/:paradaId/entrega",
  validateEntrega,
  (req, res) => controller.atualizarEntrega(req, res),
);

// Carga / Ordem de separação
router.get("/separacao", (req, res) =>
  controller.listOrdensSeparacao(req, res),
);
router.get("/separacao/:id", (req, res) =>
  controller.showOrdemSeparacao(req, res),
);
router.post("/rotas/:rotaId/separacao", (req, res) =>
  controller.createOrdemSeparacao(req, res),
);
router.post("/separacao/:id/iniciar", (req, res) =>
  controller.iniciarSeparacao(req, res),
);
router.post(
  "/separacao/:id/concluir",
  validateSeparacaoItens,
  (req, res) => controller.concluirSeparacao(req, res),
);
router.post("/separacao/:id/cancelar", (req, res) =>
  controller.cancelarSeparacao(req, res),
);

module.exports = router;
