const CatalogoRepository = require("./repository");
const EstoqueService = require("../estoque/service");
const { normalizeTipoProduto } = require("../estoque/tiposProduto");

/**
 * Cadastro de produto UNIFICADO (Passo 4).
 *
 * Antes havia dois cadastros escrevendo na mesma tabela `products` com
 * campos diferentes: o catálogo (nome, descrição, preço, categoria,
 * imagem) e o estoque (unidade, custos, mínimo). Agora o catálogo é
 * só a vitrine: criação, edição e remoção delegam para
 * `EstoqueService` — um único caminho de escrita, um único
 * `normalizeProdutoPayload`, e o `tipo` vale nos dois cadastros.
 * Leitura e categorias continuam neste repositório.
 */
function normalizeCatalogoPayload(payload = {}) {
  const isActive =
    payload.is_active !== undefined
      ? Number(payload.is_active) === 1 ||
        String(payload.is_active).toLowerCase() === "true"
      : true;

  return {
    name: String(payload.name || "").trim(),
    description:
      payload.description !== undefined
        ? String(payload.description).trim()
        : "",
    price: Number(payload.price ?? payload.preco ?? 0),
    category: String(payload.category || payload.categoria || "").trim(),
    is_active: isActive ? 1 : 0,
    tipo: normalizeTipoProduto(payload.tipo ?? payload.product_type ?? null),
    image_url: payload.image_url ?? null,
    unidade: String(payload.unidade || payload.unidade_medida || "UN").trim() || "UN",
    estoque_minimo: Number(payload.estoque_minimo ?? payload.min_stock ?? 0),
    preco_custo: Number(payload.preco_custo ?? payload.preco_custo_unitario ?? 0),
  };
}

function buildResumoCatalogo({
  total = 0,
  ativos = 0,
  inativos = 0,
  categorias = 0,
  valor_total = 0,
} = {}) {
  return {
    total: Number(total || 0),
    ativos: Number(ativos || 0),
    inativos: Number(inativos || 0),
    categorias: Number(categorias || 0),
    valor_total: Number(valor_total || 0),
  };
}

const CatalogoService = {
  async list(user, filters = {}) {
    return CatalogoRepository.listProducts(
      user.company_id || null,
      filters.search || null,
    );
  },

  async get(user, id) {
    const product = await CatalogoRepository.findProduct(
      id,
      user.company_id || null,
    );
    if (!product) {
      throw Object.assign(new Error("Producto n?o encontrado."), {
        statusCode: 404,
      });
    }
    return product;
  },

  async create(user, payload, imageUrl) {
    if (!payload.name || !String(payload.name || "").trim()) {
      throw Object.assign(new Error("Nome do produto ? obrigatorio."), {
        statusCode: 400,
      });
    }
    // Cadastro unificado: a escrita é do EstoqueService.
    const data = normalizeCatalogoPayload(payload);
    return EstoqueService.createProduto(user, {
      nome: data.name,
      observacoes: data.description,
      preco_venda: data.price,
      preco_custo: data.preco_custo,
      estoque_minimo: data.estoque_minimo,
      unidade: data.unidade,
      category: data.category,
      status: data.is_active ? "ativo" : "inativo",
      tipo: data.tipo,
      image_url: imageUrl || data.image_url || null,
    });
  },

  async update(user, id, payload, imageUrl) {
    // Só os campos presentes no payload viram override: o resto vem
    // da linha atual (merge em EstoqueService.updateProduto). Passar
    // os defaults do normalizador aqui apagaria o cadastro.
    const overrides = {};
    if (payload.name !== undefined) overrides.nome = payload.name;
    if (payload.nome !== undefined) overrides.nome = payload.nome;
    if (payload.description !== undefined) {
      overrides.observacoes = payload.description;
    }
    if (payload.observacoes !== undefined) {
      overrides.observacoes = payload.observacoes;
    }
    if (payload.price !== undefined) overrides.preco_venda = payload.price;
    if (payload.preco_venda !== undefined) {
      overrides.preco_venda = payload.preco_venda;
    }
    if (payload.preco_custo !== undefined) {
      overrides.preco_custo = payload.preco_custo;
    }
    if (payload.category !== undefined) overrides.category = payload.category;
    if (payload.categoria !== undefined) overrides.category = payload.categoria;
    if (payload.tipo !== undefined) overrides.tipo = payload.tipo;
    if (payload.status !== undefined) overrides.status = payload.status;
    if (payload.sku !== undefined) overrides.sku = payload.sku;
    if (payload.codigo !== undefined) overrides.sku = payload.codigo;
    if (payload.unidade !== undefined) overrides.unidade = payload.unidade;
    if (payload.estoque_minimo !== undefined) {
      overrides.estoque_minimo = payload.estoque_minimo;
    }
    if (payload.is_active !== undefined) {
      const ativo =
        Number(payload.is_active) === 1 ||
        String(payload.is_active).toLowerCase() === "true";
      overrides.status = ativo ? "ativo" : "inativo";
    }
    if (imageUrl) overrides.image_url = imageUrl;
    return EstoqueService.updateProduto(user, id, overrides);
  },

  async remove(user, id) {
    // Cadastro unificado: a remoção (soft delete + auditoria) é do
    // EstoqueService; a mensagem é a do catálogo.
    await EstoqueService.deleteProduto(user, id);
    return { ok: true, message: "Producto removido." };
  },

  async listCategories(user) {
    return CatalogoRepository.listCategories(user.company_id || null);
  },

  async createCategory(user, name) {
    if (!name || !String(name || "").trim()) {
      throw Object.assign(new Error("Nome da categoria ? obrigatorio."), {
        statusCode: 400,
      });
    }
    return CatalogoRepository.createCategory(
      String(name).trim(),
      user.company_id || null,
    );
  },

  async renameCategory(user, id, name) {
    return CatalogoRepository.updateCategory(
      id,
      String(name || "").trim(),
      user.company_id || null,
    );
  },

  async deleteCategory(user, id) {
    return CatalogoRepository.deleteCategory(id, user.company_id || null);
  },
};

module.exports = {
  ...CatalogoService,
  normalizeCatalogoPayload,
  buildResumoCatalogo,
};
