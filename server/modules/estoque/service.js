const EstoqueRepository = require("./repository");
const AuditService = require("../audit/service");
const ApprovalService = require("../infraestrutura/approval/service");
const EventBus = require("../_events");
const { requireCompany } = require("../../utils/tenant");
const { buildPurchaseSuggestion, TIPOS_VALIDOS } = require("./domain");
const { normalizeTipoProduto } = require("./tiposProduto");
const {
  buildReprocessamentoLockKey,
  escoposReprocessamentoConflitam,
} = require("./reprocessamento");

function normalizeProdutoPayload(payload = {}) {
  const nome = String(payload.nome || payload.name || "").trim();
  const unidade =
    String(payload.unidade || payload.unidade_medida || "UN").trim() || "UN";
  const observacoes = payload.observacoes
    ? String(payload.observacoes).trim()
    : payload.description !== undefined
      ? String(payload.description || "").trim() || null
      : null;
  const description =
    payload.description !== undefined
      ? String(payload.description || "").trim()
      : observacoes || "";

  return {
    nome,
    // Aliases canônicos: o cadastro unificado (estoque + catálogo) grava
    // sempre pelos mesmos campos — `name`/`description`/`price` são o
    // que o repositório persiste; `nome`/`observacoes`/`preco_venda`
    // são os nomes usados pelo ERP.
    name: nome,
    unidade,
    status: String(payload.status || "ativo").trim() || "ativo",
    sku: payload.sku || payload.codigo || null,
    grupo_produto_id: payload.grupo_produto_id ?? null,
    preco_custo: Number(
      payload.preco_custo ?? payload.preco_custo_unitario ?? 0,
    ),
    preco_venda: Number(
      payload.preco_venda ?? payload.preco_venda_unitario ?? payload.price ?? 0,
    ),
    price: Number(
      payload.preco_venda ?? payload.preco_venda_unitario ?? payload.price ?? 0,
    ),
    estoque_minimo: Number(payload.estoque_minimo ?? payload.min_stock ?? 0),
    observacoes,
    description,
    category: String(
      payload.category || payload.categoria || payload.status || "Geral",
    ).trim(),
    image_url: payload.image_url ?? null,
    tipo: normalizeTipoProduto(payload.tipo ?? payload.product_type ?? null),
  };
}

function buildStockSummary({
  quantity = 0,
  reserved_quantity = 0,
  available_quantity,
  min_stock = 0,
} = {}) {
  const qty = Number(quantity || 0);
  const reserved = Number(reserved_quantity || 0);
  const available = Number(available_quantity ?? qty - reserved);
  const minimum = Number(min_stock || 0);

  return {
    quantity: qty,
    reserved_quantity: reserved,
    available_quantity: available,
    min_stock: minimum,
    is_below_minimum: available < minimum,
  };
}

/** Enriquece a linha do produto com o resumo de saldo calculado em um só lugar. */
function withStockSummary(row) {
  if (!row) return row;
  return { ...row, ...buildStockSummary(row) };
}

function auditContext(user, companyId) {
  return {
    company_id: companyId,
    user_id: user && user.id ? Number(user.id) : null,
    user_name: (user && (user.name || user.email)) || null,
  };
}

/**
 * Trava de concorrência em memória do reprocessamento: um escopo
 * (empresa + produto + depósito, com "todos" sobrepondo tudo) só roda
 * um reprocessamento por vez NESTA instância. Entre instâncias, a
 * trava é o sp_getapplock do repositório, com a mesma chave
 * (buildReprocessamentoLockKey).
 */
const reprocessamentosEmAndamento = [];

function requiresAdjustmentApproval(tipo) {
  const normalized = String(tipo || "").trim().toLowerCase();
  return normalized === "ajuste" || normalized === "inventario";
}

/**
 * Ajuste de estoque e inventário alteram saldo de forma sensível:
 * exigem perfil ADMIN+ (regra `ajuste_estoque` do motor de aprovação).
 */
async function assertStockAdjustmentAllowed(user, tipo, companyId) {
  if (!requiresAdjustmentApproval(tipo)) return;

  const requires = await ApprovalService.checkRequired(
    "ajuste_estoque",
    0,
    user && user.role,
  );
  if (!requires) return;

  const approvers = await ApprovalService.getApprovers(
    "ajuste_estoque",
    0,
    companyId,
  );
  const roles = [...new Set((approvers || []).map((item) => item.role))];
  throw Object.assign(
    new Error(
      `Movimento '${tipo}' altera o saldo de estoque e exige aprovação de perfil ${roles.length ? roles.join(", ") : "ADMIN"}.`,
    ),
    { statusCode: 403 },
  );
}

const EstoqueService = {
  async listProdutos(user, filters = {}) {
    const companyId = requireCompany(user, "listar produtos");
    const rows = await EstoqueRepository.listProdutos(companyId, filters);
    return rows.map(withStockSummary);
  },

  async getProduto(user, id) {
    const companyId = requireCompany(user, "consultar produto");
    const item = await EstoqueRepository.findProdutoById(id, companyId);
    if (!item) {
      throw Object.assign(new Error("Produto não encontrado."), {
        statusCode: 404,
      });
    }
    return withStockSummary(item);
  },

  async createProduto(user, payload) {
    const companyId = requireCompany(user, "criar produto");
    const data = normalizeProdutoPayload(payload);
    if (!data.nome)
      throw Object.assign(new Error("Nome do produto é obrigatório."), {
        statusCode: 400,
      });

    const created = await EstoqueRepository.createProduto({
      ...data,
      company_id: companyId,
      name: data.nome,
      description: data.description,
      price: data.preco_venda,
      category: data.category,
      image_url: data.image_url,
      tipo: data.tipo,
      codigo: payload.codigo || payload.sku || null,
    });

    await AuditService.record({
      ...auditContext(user, companyId),
      action: "CREATE",
      entity: "products",
      entity_id: created && created.id,
      module: "estoque",
      new_values: {
        nome: data.nome,
        tipo: data.tipo,
        preco_custo: data.preco_custo,
        preco_venda: data.preco_venda,
        estoque_minimo: data.estoque_minimo,
        unidade: data.unidade,
      },
    });

    return created;
  },

  async updateProduto(user, id, payload) {
    const companyId = requireCompany(user, "atualizar produto");
    const current = await EstoqueRepository.findProdutoById(id, companyId);
    if (!current) {
      throw Object.assign(new Error("Produto não encontrado."), {
        statusCode: 404,
      });
    }
    const next = {
      ...current,
      ...normalizeProdutoPayload({ ...current, ...payload }),
    };
    const updated = await EstoqueRepository.updateProduto(id, companyId, next);

    const changes = AuditService.diff(
      {
        nome: current.name,
        tipo: current.tipo,
        preco_custo: current.preco_custo,
        preco_venda: current.preco_venda,
        estoque_minimo: current.estoque_minimo,
        unidade: current.unidade,
      },
      {
        nome: next.nome,
        tipo: next.tipo,
        preco_custo: next.preco_custo,
        preco_venda: next.preco_venda,
        estoque_minimo: next.estoque_minimo,
        unidade: next.unidade,
      },
    );

    await AuditService.record({
      ...auditContext(user, companyId),
      action: "UPDATE",
      entity: "products",
      entity_id: id,
      module: "estoque",
      old_values: changes.old_values,
      new_values: changes.new_values,
    });

    return withStockSummary(updated);
  },

  async deleteProduto(user, id) {
    const companyId = requireCompany(user, "remover produto");
    const ok = await EstoqueRepository.softDeleteProduto(id, companyId);
    if (!ok)
      throw Object.assign(new Error("Produto não encontrado."), {
        statusCode: 404,
      });
    await AuditService.record({
      ...auditContext(user, companyId),
      action: "DELETE",
      entity: "products",
      entity_id: id,
      module: "estoque",
    });
    return { ok: true, deleted: true };
  },

  async listArmazens(user) {
    const companyId = requireCompany(user, "listar depósitos");
    return EstoqueRepository.listArmazens(companyId);
  },

  async createArmazem(user, payload) {
    const companyId = requireCompany(user, "criar depósito");
    const nome = String(payload?.nome || "").trim();
    if (!nome)
      throw Object.assign(new Error("Nome do armazém é obrigatório."), {
        statusCode: 400,
      });
    const created = await EstoqueRepository.createArmazem({
      company_id: companyId,
      nome,
      endereco: payload?.endereco ? String(payload.endereco).trim() : null,
      observacoes: payload?.observacoes
        ? String(payload.observacoes).trim()
        : null,
      status: String(payload?.status || "ativo").trim() || "ativo",
    });
    await AuditService.record({
      ...auditContext(user, companyId),
      action: "CREATE",
      entity: "armazens",
      entity_id: created && created.id,
      module: "estoque",
      new_values: { nome, endereco: payload?.endereco || null },
    });
    return created;
  },
  async listSaldos(user, filters = {}) {
    const companyId = requireCompany(user, "listar saldos");
    return EstoqueRepository.listSaldos(companyId, filters);
  },

  async listMovimentos(user, filters = {}) {
    const companyId = requireCompany(user, "listar movimentos");
    return EstoqueRepository.listMovimentos(companyId, filters);
  },

  /** Produtos abaixo do estoque mínimo (fonte única: estoque/domain). */
  async listAbaixoMinimo(user) {
    const companyId = requireCompany(user, "consultar estoque mínimo");
    return EstoqueRepository.listAbaixoMinimo(companyId);
  },

  /**
   * Sugestão de compra baseada em estoque atual/reservado/mínimo e consumo real
   * do período — nunca um cálculo fixo.
   */
  async sugestaoCompra(user, filters = {}) {
    const companyId = requireCompany(user, "gerar sugestão de compra");
    const janelaDias = Math.min(
      Math.max(Number.parseInt(filters.dias, 10) || 30, 1),
      365,
    );
    const { itens } = await EstoqueRepository.listConsumoParaCompra(
      companyId,
      janelaDias,
    );
    const sugestoes = buildPurchaseSuggestion(itens, {
      janela_dias: janelaDias,
      prazo_reposicao_dias: filters.prazo_reposicao_dias,
    });

    return {
      janela_dias: janelaDias,
      prazo_reposicao_dias: Number(filters.prazo_reposicao_dias) || 15,
      total_itens: sugestoes.length,
      custo_total_estimado: sugestoes.reduce(
        (acc, item) => acc + item.custo_estimado,
        0,
      ),
      itens: sugestoes,
    };
  },

  /**
   * Reprocessa o estoque: recalcula `saldos_estoque` a partir de
   * `movimentos_estoque` (tudo ou um produto/depósito específico).
   * Corrige saldos que divergiram do histórico (ex.: escrita manual
   * no banco, movimento antigo sem reflexo no saldo).
   *
   * Concorrência: a trava em memória impede dois reprocessamentos
   * sobrepostos nesta instância (409); o repositório ainda aplica
   * sp_getapplock para instâncias diferentes.
   */
  async reprocessarEstoque(user, filters = {}) {
    const companyId = requireCompany(user, "reprocessar estoque");
    const produtoId = filters.produto_id ? Number(filters.produto_id) : null;
    const armazemId = filters.armazem_id ? Number(filters.armazem_id) : null;
    const escopo = { companyId, produtoId, armazemId };

    if (
      reprocessamentosEmAndamento.some((ativo) =>
        escoposReprocessamentoConflitam(ativo, escopo),
      )
    ) {
      throw Object.assign(
        new Error(
          "Já existe um reprocessamento de estoque em andamento para este escopo. Tente novamente em instantes.",
        ),
        { statusCode: 409 },
      );
    }

    reprocessamentosEmAndamento.push(escopo);
    try {
      const resultado = await EstoqueRepository.reprocessarEstoque(
        companyId,
        { produtoId, armazemId },
      );

      await AuditService.record({
        ...auditContext(user, companyId),
        action: "REPROCESS",
        entity: "saldos_estoque",
        module: "estoque",
        new_values: {
          produto_id: produtoId,
          armazem_id: armazemId,
          movimentos_reprocessados: resultado.movimentos_reprocessados,
          saldos_corrigidos: resultado.saldos_corrigidos,
        },
      });

      return {
        ...resultado,
        lock_key: buildReprocessamentoLockKey(companyId, produtoId, armazemId),
      };
    } finally {
      const indice = reprocessamentosEmAndamento.indexOf(escopo);
      if (indice !== -1) reprocessamentosEmAndamento.splice(indice, 1);
    }
  },

  /**
   * Registra o movimento e atualiza o saldo na mesma transação,
   * com rastreabilidade completa e auditoria.
   */
  async registrarMovimento(user, payload = {}) {
    const companyId = requireCompany(user, "registrar movimento de estoque");
    const tipo = String(payload.tipo || "").trim().toLowerCase();
    if (!TIPOS_VALIDOS.includes(tipo)) {
      throw Object.assign(
        new Error(
          `Tipo de movimento inválido: '${payload.tipo}'. Tipos aceitos: ${TIPOS_VALIDOS.join(", ")}.`,
        ),
        { statusCode: 400 },
      );
    }

    await assertStockAdjustmentAllowed(user, tipo, companyId);

    const result = await EstoqueRepository.createMovimentoEstoque({
      company_id: companyId,
      produto_id: payload.produto_id,
      armazem_id: payload.armazem_id,
      armazem_destino_id: payload.armazem_destino_id,
      tipo,
      quantidade: payload.quantidade,
      custo_unitario: payload.custo_unitario,
      origem_tipo: payload.origem_tipo || "manual",
      origem_id: payload.origem_id || null,
      documento_id: payload.documento_id || null,
      usuario_id: user && user.id ? Number(user.id) : null,
      observacao: payload.observacao || null,
      data: payload.data,
    });

    await AuditService.record({
      ...auditContext(user, companyId),
      action: tipo === "inventario" ? "INVENTORY" : "MOVE",
      entity: "movimentos_estoque",
      entity_id: result.movimento && result.movimento.id,
      module: "estoque",
      new_values: {
        tipo,
        produto_id: payload.produto_id,
        armazem_id: payload.armazem_id,
        armazem_destino_id: payload.armazem_destino_id || null,
        quantidade: Number(payload.quantidade),
        saldo_resultante: result.saldo,
        saldo_destino: result.saldo_destino,
        observacao: payload.observacao || null,
      },
    });

    EventBus.emit("estoque_movimento_registrado", {
      company_id: companyId,
      movimento_id: result.movimento && result.movimento.id,
      produto_id: Number(payload.produto_id),
      armazem_id: Number(payload.armazem_id),
      tipo,
      quantidade: Number(payload.quantidade),
      saldo: result.saldo,
      usuario_id: user && user.id,
      timestamp: new Date().toISOString(),
    });

    return result;
  },
};

module.exports = {
  ...EstoqueService,

  normalizeProdutoPayload,
  buildStockSummary,
  withStockSummary,
};
