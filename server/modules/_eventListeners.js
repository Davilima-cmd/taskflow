/**
 * Registra listeners do Event Bus para integração entre módulos.
 * Chamado na inicialização do servidor (server/index.js).
 *
 * Integrações:
 * - compra_recebida → estoque (registra entrada de produtos) + financeiro (cria conta a pagar)
 * - pedido_pago → financeiro (baixa conta a receber via processaBaixaReceber)
 * - estoque_movimento_registrado (entrada) → pedidos (reavalia pedidos aguardando estoque)
 * - estoque_abaixo_minimo → notificações (ainda sem implementação: o
 *   NotificationsService não tem criarAlertaEstoqueBaixo)
 */

const EventBus = require("./_events");
const EstoqueService = require("./estoque/service");
const EstoqueRepository = require("./estoque/repository");
const ComprasRepository = require("./compras/repository");
const FinanceiroService = require("./financeiro/service");
const FinanceiroRepository = require("./financeiro/repository");
const PedidosService = require("./pedidos/service");
const NotificationsService = require("./notifications/service");

function registerEventListeners() {
  // Quando uma compra é recebida, dar entrada no estoque e criar conta a pagar
  EventBus.on("compra_recebida", async (payload) => {
    try {
      const companyId = payload.company_id;
      const compraId = payload.compra_id;
      console.log("[EventBus] compra_recebida:", compraId);
      if (!companyId || !compraId) {
        console.warn("[EventBus] compra_recebida sem company_id/compra_id; ignorado.");
        return;
      }
      const usuario = { company_id: companyId, id: payload.recebido_por || null };
      const compra = await ComprasRepository.findById(compraId, companyId);

      // 1. Entrada no estoque, um movimento por item recebido.
      // A compra não tem tabela de itens: a lista vem no evento (receive).
      const itens = Array.isArray(payload.itens) ? payload.itens : [];
      for (const item of itens) {
        const produtoId = Number(item.produto_id ?? item.product_id ?? 0) || null;
        const quantidade = Number(item.quantidade ?? item.quantity ?? 0) || 0;
        if (!produtoId || !(quantidade > 0)) continue;

        const jaEntrou = await EstoqueRepository.existeMovimentoOrigem(
          companyId,
          "compra",
          compraId,
          "entrada",
          produtoId,
        );
        if (jaEntrou) {
          console.log(
            `[EventBus] compra_recebida: entrada do produto ${produtoId} já registrada; ignorada.`,
          );
          continue;
        }

        let armazemId = Number(item.armazem_id ?? item.armazemId ?? 0) || null;
        if (!armazemId) {
          const armazens = await EstoqueRepository.listArmazens(companyId);
          armazemId = armazens.length ? armazens[0].id : null;
        }
        if (!armazemId) {
          console.warn(
            `[EventBus] compra_recebida: sem depósito na empresa; entrada do produto ${produtoId} ignorada.`,
          );
          continue;
        }

        try {
          await EstoqueService.registrarMovimento(usuario, {
            tipo: "entrada",
            produto_id: produtoId,
            armazem_id: armazemId,
            quantidade,
            custo_unitario: Number(item.custo_unitario ?? 0) || 0,
            origem_tipo: "compra",
            origem_id: compraId,
            observacao: `Entrada compra #${compraId}`,
          });
        } catch (err) {
          console.error(
            `[EventBus] compra_recebida: falha na entrada do produto ${produtoId}:`,
            err.message,
          );
        }
      }

      // 2. Conta a pagar (DESPESA) com o valor total da compra.
      const valorTotal = compra ? Number(compra.valor_total || 0) : 0;
      if (valorTotal > 0) {
        const existente = await FinanceiroRepository.findByReference(
          "compra",
          compraId,
          companyId,
        );
        if (existente) {
          console.log("[EventBus] compra_recebida: conta a pagar já existe; ignorada.");
        } else {
          const numero = compra && compra.numero ? ` ${compra.numero}` : ` #${compraId}`;
          await FinanceiroService.create(usuario, {
            type: "DESPESA",
            amount: valorTotal,
            status: "PENDENTE",
            description: `Compra${numero}`,
            category: "Compras",
            reference_type: "compra",
            reference_id: compraId,
          });
        }
      } else {
        console.log("[EventBus] compra_recebida: compra sem valor total; conta a pagar não criada.");
      }
    } catch (err) {
      console.error("[EventBus] Erro no listener compra_recebida:", err.message);
    }
  });

  // Quando um pedido é pago, dar baixa no financeiro
  EventBus.on("pedido_pago", async (payload) => {
    try {
      console.log("[EventBus] pedido_pago:", payload.pedido_id);
      if (typeof FinanceiroService.processaBaixaReceber !== "function") {
        console.warn(
          "[EventBus] pedido_pago: FinanceiroService.processaBaixaReceber ainda não existe; baixa pendente de implementação.",
        );
        return;
      }
      await FinanceiroService.processaBaixaReceber({
        companyId: payload.company_id,
        pedidoId: payload.pedido_id,
      });
    } catch (err) {
      console.error("[EventBus] Erro no listener pedido_pago:", err.message);
    }
  });

  // Entrada de estoque pode liberar pedidos aguardando estoque.
  EventBus.on("estoque_movimento_registrado", async (payload) => {
    try {
      if (String(payload.tipo || "").toLowerCase() !== "entrada") return;
      if (!payload.company_id || !payload.produto_id) return;
      await PedidosService.reavaliarPedidosAguardandoEstoque(
        payload.company_id,
        Number(payload.produto_id),
      );
    } catch (err) {
      console.error("[EventBus] Erro no listener estoque_movimento_registrado:", err.message);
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
