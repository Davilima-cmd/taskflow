const EstoqueRepository = require("./repository");

function normalizeProdutoPayload(payload = {}) {
  const nome = String(payload.nome || payload.name || "").trim();
  const unidade =
    String(payload.unidade || payload.unidade_medida || "UN").trim() || "UN";
  const observacoes = payload.observacoes
    ? String(payload.observacoes).trim()
    : null;

  return {
    nome,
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
    estoque_minimo: Number(payload.estoque_minimo ?? payload.min_stock ?? 0),
    observacoes,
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

const EstoqueService = {
  async listProdutos(user, filters = {}) {
    return EstoqueRepository.listProdutos(user.company_id || null, filters);
  },

  async getProduto(user, id) {
    const item = await EstoqueRepository.findProdutoById(
      id,
      user.company_id || null,
    );
    if (!item)
      throw Object.assign(new Error("Produto não encontrado."), {
        statusCode: 404,
      });
    return item;
  },

  async createProduto(user, payload) {
    const data = normalizeProdutoPayload(payload);
    if (!data.nome)
      throw Object.assign(new Error("Nome do produto é obrigatório."), {
        statusCode: 400,
      });
    if (!data.unidade)
      throw Object.assign(new Error("Unidade do produto é obrigatória."), {
        statusCode: 400,
      });

    return EstoqueRepository.createProduto({
      ...data,
      company_id: user.company_id || null,
      name: data.nome,
      description: data.observacoes || "",
      price: data.preco_venda,
      category: data.status || "Geral",
      codigo: payload.codigo || payload.sku || null,
    });
  },

  async updateProduto(user, id, payload) {
    const companyId = user.company_id || null;
    const current = await EstoqueRepository.findProdutoById(id, companyId);
    if (!current)
      throw Object.assign(new Error("Produto não encontrado."), {
        statusCode: 404,
      });
    const next = {
      ...current,
      ...normalizeProdutoPayload({ ...current, ...payload }),
      company_id: companyId,
    };
    return EstoqueRepository.updateProduto(id, companyId, next);
  },

  async deleteProduto(user, id) {
    const companyId = user.company_id || null;
    const ok = await EstoqueRepository.softDeleteProduto(id, companyId);
    if (!ok)
      throw Object.assign(new Error("Produto não encontrado."), {
        statusCode: 404,
      });
    return { ok: true, deleted: true };
  },

  async listArmazens(user) {
    return EstoqueRepository.listArmazens(user.company_id || null);
  },

  async createArmazem(user, payload) {
    const nome = String(payload?.nome || "").trim();
    if (!nome)
      throw Object.assign(new Error("Nome do armazém é obrigatório."), {
        statusCode: 400,
      });
    return EstoqueRepository.createArmazem({
      company_id: user.company_id || null,
      nome,
      endereco: payload?.endereco ? String(payload.endereco).trim() : null,
      observacoes: payload?.observacoes
        ? String(payload.observacoes).trim()
        : null,
      status: String(payload?.status || "ativo").trim() || "ativo",
    });
  },

  async listSaldos(user, filters = {}) {
    return EstoqueRepository.listSaldos(user.company_id || null, filters);
  },

  async registrarMovimento(user, payload) {
    const produtoId = Number(payload.produto_id || 0);
    const armazemId = Number(payload.armazem_id || 0);
    if (!produtoId || !armazemId)
      throw Object.assign(new Error("Produto e armazém são obrigatórios."), {
        statusCode: 400,
      });
    return EstoqueRepository.createMovimentoEstoque({
      company_id: user.company_id || null,
      produto_id: produtoId,
      armazem_id: armazemId,
      tipo: payload.tipo || "entrada",
      quantidade: Number(payload.quantidade || 0),
      custo_unitario: Number(payload.custo_unitario || 0),
      origem_tipo: payload.origem_tipo || "manual",
      origem_id: payload.origem_id || null,
      documento_id: payload.documento_id || null,
      data: payload.data || new Date().toISOString(),
    });
  },
};

module.exports = {
  ...EstoqueService,
  normalizeProdutoPayload,
  buildStockSummary,
};
