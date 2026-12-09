/**
 * Balanço de estoque — Passo 4 do plano (completar o Estoque).
 *
 * Fluxo: contagem → conferência → aplicação.
 *   EM_CONTAGEM     balanço criado; itens podem ter a contagem editada.
 *   EM_CONFERENCIA  contagem fechada; diferenças prontas para revisar.
 *   APLICADO        diferenças aplicadas no estoque (movimento
 *                   `inventario`, já com aprovação ADMIN+).
 *   CANCELADO       descartado antes de aplicar.
 *
 * A aplicação usa `EstoqueService.registrarMovimento`, então passa
 * pelas mesmas travas do domínio e pela mesma aprovação de ajuste/
 * inventário (`assertStockAdjustmentAllowed`, regra `ajuste_estoque`).
 * É idempotente e retomável: itens já aplicados (movimento
 * origem_tipo 'balanco' existente) são pulados, e um balanço que
 * parou no meio fica em APLICANDO até a próxima tentativa.
 *
 * Caso especial — contagem zero: o domínio rejeita movimento
 * `inventario` com quantidade zero, então a zeragem é feita com
 * `ajuste` de delta negativo (contada − sistema). Também exige
 * aprovação ADMIN+, como todo ajuste.
 *
 * LIMITE CONHECIDO — reserva maior que a contagem: se o produto tem
 * reserva maior que a quantidade contada, o domínio bloqueia o
 * `inventario` (reservado nunca pode ser maior que o físico). A
 * aplicação falha nesse item, o balanço fica em APLICANDO e a
 * retomada só passa depois que a reserva for resolvida (cancelamento
 * ou doc. saída). Nenhum outro item é afetado.
 */

const EstoqueRepository = require("./repository");
const EstoqueService = require("./service");
const AuditService = require("../audit/service");
const EventBus = require("../_events");
const { requireCompany } = require("../../utils/tenant");

const STATUS_BALANCO = {
  EM_CONTAGEM: "EM_CONTAGEM",
  EM_CONFERENCIA: "EM_CONFERENCIA",
  APLICANDO: "APLICANDO",
  APLICADO: "APLICADO",
  CANCELADO: "CANCELADO",
};

function round2(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Acrescenta `diferenca` (contada − sistema) e totais ao balanço. */
function withDiferencas(balanco) {
  if (!balanco) return balanco;
  const itens = (balanco.itens || []).map((item) => ({
    ...item,
    diferenca: round2(
      Number(item.quantidade_contada || 0) -
        Number(item.quantidade_sistema || 0),
    ),
  }));
  return {
    ...balanco,
    itens,
    total_itens: itens.length,
    itens_com_diferenca: itens.filter((item) => item.diferenca !== 0).length,
  };
}

function auditContext(user, companyId) {
  return {
    company_id: companyId,
    user_id: user && user.id ? Number(user.id) : null,
    user_name: (user && (user.name || user.email)) || null,
  };
}

function notFoundError() {
  return Object.assign(new Error("Balanço não encontrado."), {
    statusCode: 404,
  });
}

function statusError(id, statusAtual, esperado) {
  return Object.assign(
    new Error(
      `Balanço #${id} está ${statusAtual} e não pode seguir para ${esperado}.`,
    ),
    { statusCode: 409 },
  );
}

const BalancoService = {
  async listBalancos(user, filters = {}) {
    const companyId = requireCompany(user, "listar balanços");
    const rows = await EstoqueRepository.listBalancos(companyId, filters);
    return rows.map((row) => ({
      ...row,
      total_itens: Number(row.total_itens || 0),
      itens_com_diferenca: Number(row.itens_com_diferenca || 0),
    }));
  },

  async getBalanco(user, id) {
    const companyId = requireCompany(user, "consultar balanço");
    const balanco = await EstoqueRepository.findBalancoById(id, companyId);
    if (!balanco) throw notFoundError();
    return withDiferencas(balanco);
  },

  /**
   * Cria o balanço em EM_CONTAGEM, com o snapshot do saldo físico
   * de cada item no momento da criação.
   */
  async createBalanco(user, payload = {}) {
    const companyId = requireCompany(user, "criar balanço");
    const armazemId = Number(payload.armazem_id || 0);
    if (!armazemId) {
      throw Object.assign(new Error("armazem_id é obrigatório."), {
        statusCode: 400,
      });
    }

    const armazens = await EstoqueRepository.listArmazens(companyId);
    if (!armazens.some((a) => Number(a.id) === armazemId)) {
      throw Object.assign(new Error("Depósito não encontrado."), {
        statusCode: 404,
      });
    }

    const itensPayload = Array.isArray(payload.itens) ? payload.itens : [];
    if (!itensPayload.length) {
      throw Object.assign(
        new Error("O balanço precisa de ao menos um item contado."),
        { statusCode: 400 },
      );
    }

    const saldos = await EstoqueRepository.listSaldos(companyId, {
      armazem_id: armazemId,
    });
    const fisicoPorProduto = new Map(
      saldos.map((s) => [Number(s.product_id), Number(s.quantity || 0)]),
    );

    const itens = [];
    const vistos = new Set();
    for (const raw of itensPayload) {
      const produtoId = Number(raw.produto_id ?? raw.product_id ?? 0);
      if (!produtoId) {
        throw Object.assign(
          new Error("Todo item do balanço precisa de produto."),
          { statusCode: 400 },
        );
      }
      if (vistos.has(produtoId)) {
        throw Object.assign(
          new Error(`Produto ${produtoId} repetido no balanço.`),
          { statusCode: 400 },
        );
      }
      vistos.add(produtoId);

      const contada = Number(
        raw.quantidade_contada ?? raw.quantidade ?? raw.quantity,
      );
      if (!Number.isFinite(contada) || contada < 0) {
        throw Object.assign(
          new Error(
            `Quantidade contada do produto ${produtoId} é inválida (use 0 ou mais).`,
          ),
          { statusCode: 400 },
        );
      }

      const produto = await EstoqueRepository.findProdutoById(
        produtoId,
        companyId,
      );
      if (!produto) {
        throw Object.assign(
          new Error(`Produto ${produtoId} não encontrado.`),
          { statusCode: 404 },
        );
      }

      itens.push({
        product_id: produtoId,
        quantidade_sistema: fisicoPorProduto.get(produtoId) || 0,
        quantidade_contada: contada,
      });
    }

    const balanco = await EstoqueRepository.createBalanco({
      company_id: companyId,
      armazem_id: armazemId,
      criado_por: user && user.id ? Number(user.id) : null,
      observacoes: payload.observacoes
        ? String(payload.observacoes).trim()
        : null,
      itens,
    });

    await AuditService.record({
      ...auditContext(user, companyId),
      action: "CREATE",
      entity: "balancos",
      entity_id: balanco && balanco.id,
      module: "estoque",
      new_values: {
        armazem_id: armazemId,
        total_itens: itens.length,
      },
    });

    return this.getBalanco(user, balanco.id);
  },

  /** Corrige a contagem de um item — só enquanto EM_CONTAGEM. */
  async atualizarItemBalanco(user, balancoId, itemId, quantidadeContada) {
    const companyId = requireCompany(user, "editar contagem do balanço");
    const contada = Number(quantidadeContada);
    if (!Number.isFinite(contada) || contada < 0) {
      throw Object.assign(
        new Error("Quantidade contada inválida (use 0 ou mais)."),
        { statusCode: 400 },
      );
    }
    const ok = await EstoqueRepository.updateBalancoItem(
      itemId,
      balancoId,
      companyId,
      contada,
    );
    if (!ok) {
      const balanco = await EstoqueRepository.findBalancoById(
        balancoId,
        companyId,
      );
      if (!balanco) throw notFoundError();
      throw statusError(balancoId, balanco.status, "edição da contagem");
    }
    return this.getBalanco(user, balancoId);
  },

  /** EM_CONTAGEM → EM_CONFERENCIA. */
  async conferirBalanco(user, id) {
    const companyId = requireCompany(user, "conferir balanço");
    const ok = await EstoqueRepository.transicionarBalanco(
      id,
      companyId,
      [STATUS_BALANCO.EM_CONTAGEM],
      STATUS_BALANCO.EM_CONFERENCIA,
      { conferido_por: user && user.id ? Number(user.id) : null },
    );
    if (!ok) {
      const balanco = await EstoqueRepository.findBalancoById(id, companyId);
      if (!balanco) throw notFoundError();
      throw statusError(id, balanco.status, STATUS_BALANCO.EM_CONFERENCIA);
    }
    await AuditService.record({
      ...auditContext(user, companyId),
      action: "UPDATE",
      entity: "balancos",
      entity_id: id,
      module: "estoque",
      new_values: { status: STATUS_BALANCO.EM_CONFERENCIA },
    });
    return this.getBalanco(user, id);
  },

  /** EM_CONTAGEM / EM_CONFERENCIA → CANCELADO. */
  async cancelarBalanco(user, id) {
    const companyId = requireCompany(user, "cancelar balanço");
    const ok = await EstoqueRepository.transicionarBalanco(
      id,
      companyId,
      [STATUS_BALANCO.EM_CONTAGEM, STATUS_BALANCO.EM_CONFERENCIA],
      STATUS_BALANCO.CANCELADO,
      {},
    );
    if (!ok) {
      const balanco = await EstoqueRepository.findBalancoById(id, companyId);
      if (!balanco) throw notFoundError();
      throw statusError(id, balanco.status, STATUS_BALANCO.CANCELADO);
    }
    await AuditService.record({
      ...auditContext(user, companyId),
      action: "CANCEL",
      entity: "balancos",
      entity_id: id,
      module: "estoque",
      new_values: { status: STATUS_BALANCO.CANCELADO },
    });
    return this.getBalanco(user, id);
  },

  /**
   * Aplica o balanço: cada item com diferença vira movimento de
   * inventário (contagem absoluta) — ou ajuste negativo quando a
   * contagem é zero. Itens sem diferença não geram movimento.
   * Retomável: uma segunda chamada pula os itens já aplicados.
   */
  async aplicarBalanco(user, id) {
    const companyId = requireCompany(user, "aplicar balanço");

    const balanco = await EstoqueRepository.claimBalancoParaAplicacao(
      id,
      companyId,
    );
    if (!balanco) {
      const atual = await EstoqueRepository.findBalancoById(id, companyId);
      if (!atual) throw notFoundError();
      if (atual.status === STATUS_BALANCO.APLICADO) {
        return {
          ...withDiferencas(atual),
          ja_aplicado: true,
          itens_aplicados: 0,
          itens_sem_diferenca: 0,
          itens_ja_aplicados: (atual.itens || []).length,
        };
      }
      throw statusError(id, atual.status, STATUS_BALANCO.APLICADO);
    }

    let aplicados = 0;
    let semDiferenca = 0;
    let jaAplicados = 0;

    for (const item of balanco.itens || []) {
      const diferenca = round2(
        Number(item.quantidade_contada || 0) -
          Number(item.quantidade_sistema || 0),
      );
      if (diferenca === 0) {
        semDiferenca += 1;
        continue;
      }

      // Idempotência da retomada: um movimento de balanço para este
      // produto já existe (a tentativa anterior parou depois dele).
      const jaInventario = await EstoqueRepository.existeMovimentoOrigem(
        companyId,
        "balanco",
        balanco.id,
        "inventario",
        item.product_id,
      );
      const jaAjuste = jaInventario
        ? false
        : await EstoqueRepository.existeMovimentoOrigem(
            companyId,
            "balanco",
            balanco.id,
            "ajuste",
            item.product_id,
          );
      if (jaInventario || jaAjuste) {
        jaAplicados += 1;
        continue;
      }

      const observacao =
        `Balanço #${balanco.id} — contagem ${item.quantidade_contada} ` +
        `(sistema ${item.quantidade_sistema})`;

      if (Number(item.quantidade_contada) > 0) {
        await EstoqueService.registrarMovimento(user, {
          tipo: "inventario",
          produto_id: item.product_id,
          armazem_id: balanco.armazem_id,
          quantidade: Number(item.quantidade_contada),
          origem_tipo: "balanco",
          origem_id: balanco.id,
          observacao,
        });
      } else {
        // Contagem zero: o domínio rejeita inventario com quantidade 0.
        await EstoqueService.registrarMovimento(user, {
          tipo: "ajuste",
          produto_id: item.product_id,
          armazem_id: balanco.armazem_id,
          quantidade: diferenca,
          origem_tipo: "balanco",
          origem_id: balanco.id,
          observacao: `${observacao} (zeragem via ajuste)`,
        });
      }
      aplicados += 1;
    }

    await EstoqueRepository.marcarBalancoAplicado(
      balanco.id,
      companyId,
      user && user.id ? Number(user.id) : null,
    );

    await AuditService.record({
      ...auditContext(user, companyId),
      action: "INVENTORY",
      entity: "balancos",
      entity_id: balanco.id,
      module: "estoque",
      new_values: {
        status: STATUS_BALANCO.APLICADO,
        itens_aplicados: aplicados,
        itens_sem_diferenca: semDiferenca,
        itens_ja_aplicados: jaAplicados,
      },
    });

    EventBus.emit("balanco_aplicado", {
      company_id: companyId,
      balanco_id: balanco.id,
      armazem_id: balanco.armazem_id,
      itens_aplicados: aplicados,
      usuario_id: user && user.id,
      timestamp: new Date().toISOString(),
    });

    const aplicado = await this.getBalanco(user, balanco.id);
    return {
      ...aplicado,
      ja_aplicado: false,
      itens_aplicados: aplicados,
      itens_sem_diferenca: semDiferenca,
      itens_ja_aplicados: jaAplicados,
    };
  },
};

module.exports = {
  ...BalancoService,
  STATUS_BALANCO,
  withDiferencas,
};
