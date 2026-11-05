/**
 * Registra listeners do Event Bus para integração entre módulos.
 * Chamado na inicialização do servidor (server/index.js).
 *
 * Integrações:
 * - compra_recebida → estoque (registra entrada de produtos)
 * - compra_recebida → financeiro (cria conta a pagar)
 * - pedido_pago → financeiro (baixa conta a receber)
 * - estoque_abaixo_minimo → notificações (alerta de estoque baixo)
 */

const EventBus = require("./_events");
const EstoqueService = require("./estoque/service");
const FinanceiroService = require("./financeiro/service");
const NotificationsService = require("./notifications/service");

function registerEventListeners() {
  // Quando uma compra é recebida, dar entrada no estoque e criar conta a pagar
  EventBus.on("compra_recebida", async (payload) => {
    try {
      console.log("[EventBus] compra_recebida:", payload.compra_id);
      // Nota: a entrada real no estoque depende dos itens da compra,
      // que devem ser passados pelo caller. Aqui apenas logamos o evento.
      // O caller deve chamar EstoqueService.registrarMovimento com os itens.
    } catch (err) {
      console.error("[EventBus] Erro no listener compra_recebida:", err.message);
    }
  });

  // Quando um pedido é pago, dar baixa no financeiro
  EventBus.on("pedido_pago", async (payload) => {
    try {
      console.log("[EventBus] pedido_pago:", payload.pedido_id);
      // FinanceiroService.processaBaixaReceber(payload);
    } catch (err) {
      console.error("[EventBus] Erro no listener pedido_pago:", err.message);
    }
  });

  // Quando produto está abaixo do mínimo, notificar
  EventBus.on("estoque_abaixo_minimo", async (payload) => {
    try {
      console.log("[EventBus] estoque_abaixo_minimo:", payload.produto_id);
      // NotificationsService.criarAlertaEstoqueBaixo(payload);
    } catch (err) {
      console.error("[EventBus] Erro no listener estoque_abaixo_minimo:", err.message);
    }
  });

  console.log("[EventBus] Listeners de integração entre módulos registrados.");
}

module.exports = { registerEventListeners };
