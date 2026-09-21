const CatalogoRepository = require("./repository");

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
    return CatalogoRepository.createProduct({
      name: String(payload.name).trim(),
      description: payload.description || "",
      price: parseFloat(payload.price || 0) || 0,
      category: payload.category || "",
      image_url: imageUrl,
      company_id: user.company_id || null,
    });
  },

  async update(user, id, payload, imageUrl) {
    const current = await CatalogoRepository.findProduct(
      id,
      user.company_id || null,
    );
    if (!current) {
      throw Object.assign(new Error("Producto n?o encontrado."), {
        statusCode: 404,
      });
    }
    const data = { ...payload, company_id: user.company_id || null };
    if (imageUrl) data.image_url = imageUrl;
    return CatalogoRepository.updateProduct(id, data);
  },

  async remove(user, id) {
    const ok = await CatalogoRepository.softDeleteProduct(
      id,
      user.company_id || null,
    );
    if (!ok) {
      throw Object.assign(new Error("Producto n?o encontrado."), {
        statusCode: 404,
      });
    }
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
