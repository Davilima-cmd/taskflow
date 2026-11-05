/**
 * State Machine para o ciclo de vida de Compras.
 *
 * Transições permitidas:
 *   DRAFT      → PENDING_APPROVAL, APPROVED, ERROR
 *   PENDING_APPROVAL → APPROVED, REJECTED
 *   APPROVED   → ORDERED
 *   REJECTED   → (terminal)
 *   ORDERED    → RECEIVED, CANCELLED
 *   RECEIVED   → INVOICED, CLOSED
 *   INVOICED   → CLOSED
 *   CANCELLED  → (terminal)
 *   CLOSED     → (terminal)
 *   ERROR      → DRAFT
 */

const TIPOS_STATUS = [
  "DRAFT",
  "PENDING_APPROVAL",
  "APPROVED",
  "REJECTED",
  "ORDERED",
  "RECEIVED",
  "INVOICED",
  "CANCELLED",
  "CLOSED",
  "ERROR",
];

const TRANSICOES_VALIDAS = {
  DRAFT: ["PENDING_APPROVAL", "APPROVED", "ERROR"],
  PENDING_APPROVAL: ["APPROVED", "REJECTED"],
  APPROVED: ["ORDERED"],
  REJECTED: [],
  ORDERED: ["RECEIVED", "CANCELLED"],
  RECEIVED: ["INVOICED", "CLOSED"],
  INVOICED: ["CLOSED"],
  CANCELLED: [],
  CLOSED: [],
  ERROR: ["DRAFT"],
};

class CompraStateMachine {
  static statusValido(status) {
    return TIPOS_STATUS.includes(String(status || "").toUpperCase());
  }

  static podeTransicionar(statusAtual, novoStatus) {
    const atual = String(statusAtual || "").toUpperCase();
    const novo = String(novoStatus || "").toUpperCase();
    if (!this.statusValido(atual) || !this.statusValido(novo)) return false;
    const permitidos = TRANSICOES_VALIDAS[atual] || [];
    return permitidos.includes(novo);
  }

  static async transicionar(compra, novoStatus, usuarioId, companyId) {
    if (!compra) {
      throw Object.assign(new Error("Compra não encontrada."), {
        statusCode: 404,
      });
    }
    const atual = String(compra.status || "DRAFT").toUpperCase();
    const novo = String(novoStatus || "").toUpperCase();

    if (!this.podeTransicionar(atual, novo)) {
      throw Object.assign(
        new Error(
          `Transição inválida de compra: ${atual} → ${novo}. Transições permitidas de ${atual}: ${(TRANSICOES_VALIDAS[atual] || []).join(", ") || "nenhuma"}`,
        ),
        { statusCode: 400 },
      );
    }

    const { query } = require("../../db");
    await query(
      "UPDATE compras SET status = $1, updated_at = GETDATE(), updated_by = $2 WHERE id = $3 AND company_id = $4",
      [novo, usuarioId, compra.id, companyId],
    );

    const EventBus = require("../_events");
    EventBus.emit("compra_status_alterado", {
      compra_id: compra.id,
      status_anterior: atual,
      status_novo: novo,
      usuario_id: usuarioId,
      company_id: companyId,
      valor_total: compra.valor_total,
    });

    return { ...compra, status: novo };
  }

  static transicoesPermitidas(statusAtual) {
    const atual = String(statusAtual || "DRAFT").toUpperCase();
    return TRANSICOES_VALIDAS[atual] || [];
  }
}

module.exports = CompraStateMachine;
