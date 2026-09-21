const VendedoresRepository = require("./repository");

function normalizeVendedorPayload(payload = {}) {
  const isActive =
    payload.is_active !== undefined
      ? Number(payload.is_active) === 1 ||
        String(payload.is_active).toLowerCase() === "true"
      : true;

  return {
    name: String(payload.name || "").trim(),
    phone: String(payload.phone || "").replace(/\D/g, "") || "",
    email: String(payload.email || "")
      .trim()
      .toLowerCase(),
    commission_rate: Number(payload.commission_rate ?? payload.comissao ?? 0),
    is_active: isActive ? 1 : 0,
  };
}

function buildResumoVendedores({
  total = 0,
  ativos = 0,
  inativos = 0,
  comissao_total = 0,
} = {}) {
  return {
    total: Number(total || 0),
    ativos: Number(ativos || 0),
    inativos: Number(inativos || 0),
    comissao_total: Number(comissao_total || 0),
    ativos_total: Number(ativos || 0),
  };
}

const VendedoresService = {
  async list(user, filters = {}) {
    return VendedoresRepository.list(
      user.company_id || null,
      filters.active === "true" || filters.active === "1",
    );
  },

  async get(user, id) {
    const seller = await VendedoresRepository.find(id, user.company_id || null);
    if (!seller) {
      throw Object.assign(new Error("Vendedor n?o encontrado."), {
        statusCode: 404,
      });
    }
    return seller;
  },

  async create(user, payload) {
    if (!payload.name || !String(payload.name || "").trim()) {
      throw Object.assign(new Error("Nome do vendedor ? obrigatorio."), {
        statusCode: 400,
      });
    }
    return VendedoresRepository.create({
      ...payload,
      company_id: user.company_id || null,
    });
  },

  async update(user, id, payload) {
    const current = await VendedoresRepository.find(
      id,
      user.company_id || null,
    );
    if (!current) {
      throw Object.assign(new Error("Vendedor n?o encontrado."), {
        statusCode: 404,
      });
    }
    return VendedoresRepository.update(id, {
      ...payload,
      company_id: user.company_id || null,
    });
  },

  async remove(user, id) {
    const ok = await VendedoresRepository.softDelete(
      id,
      user.company_id || null,
    );
    if (!ok) {
      throw Object.assign(new Error("Vendedor n?o encontrado."), {
        statusCode: 404,
      });
    }
    return { ok: true };
  },

  async sales(user) {
    return VendedoresRepository.salesSummary(user.company_id || null);
  },
};

module.exports = {
  ...VendedoresService,
  normalizeVendedorPayload,
  buildResumoVendedores,
};
