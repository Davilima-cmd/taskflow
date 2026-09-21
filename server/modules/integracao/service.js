const IntegracaoRepository = require("./repository");

function normalizeClientePayload(payload = {}) {
  const nome = String(payload.nome || "").trim();
  const telefone = payload.telefone ? String(payload.telefone).trim() : "";

  return {
    nome,
    status: String(payload.status || "ativo").trim() || "ativo",
    email: payload.email ? String(payload.email).trim() : null,
    telefone,
    documento: payload.documento ? String(payload.documento).trim() : null,
    grupo_cliente_id: payload.grupo_cliente_id ?? null,
    endereco: payload.endereco ? String(payload.endereco).trim() : null,
    observacoes: payload.observacoes
      ? String(payload.observacoes).trim()
      : null,
  };
}

function buildDuplicateKey(data = {}) {
  const documento = data.documento ? String(data.documento).trim() : "";
  if (documento) {
    return { documento };
  }

  const nome = data.nome ? String(data.nome).trim() : "";
  const telefone = data.telefone ? String(data.telefone).trim() : "";
  const email = data.email ? String(data.email).trim() : "";

  if (nome && telefone) return { nome, telefone };
  if (nome && email) return { nome, email };
  return { nome: nome || null };
}

const IntegracaoService = {
  async listClientes(user, filters = {}) {
    return IntegracaoRepository.listClientes(
      user.tenant_id || user.company_id || null,
      filters,
    );
  },

  async getCliente(user, id) {
    const cliente = await IntegracaoRepository.findClienteById(
      id,
      user.tenant_id || user.company_id || null,
    );
    if (!cliente) {
      throw Object.assign(new Error("Cliente não encontrado."), {
        statusCode: 404,
      });
    }
    return cliente;
  },

  async createCliente(user, payload) {
    const normalized = normalizeClientePayload(payload);
    if (!normalized.nome) {
      throw Object.assign(new Error("Nome do cliente é obrigatório."), {
        statusCode: 400,
      });
    }

    const tenantId = user.tenant_id || user.company_id || null;
    const duplicate = await IntegracaoRepository.findClienteByDuplicate(
      tenantId,
      normalized,
    );
    if (duplicate) {
      throw Object.assign(
        new Error(
          "Cliente duplicado com base no documento ou identificação cadastral.",
        ),
        { statusCode: 409 },
      );
    }

    return IntegracaoRepository.createCliente({
      ...normalized,
      tenant_id: tenantId,
      company_id: user.company_id || null,
      codigo: payload.codigo || null,
    });
  },

  async updateCliente(user, id, payload) {
    const tenantId = user.tenant_id || user.company_id || null;
    const current = await IntegracaoRepository.findClienteById(id, tenantId);
    if (!current) {
      throw Object.assign(new Error("Cliente não encontrado."), {
        statusCode: 404,
      });
    }
    const next = {
      ...current,
      ...normalizeClientePayload({ ...current, ...payload }),
    };
    return IntegracaoRepository.updateCliente(id, tenantId, next);
  },

  async deleteCliente(user, id) {
    const tenantId = user.tenant_id || user.company_id || null;
    const ok = await IntegracaoRepository.softDeleteCliente(id, tenantId);
    if (!ok) {
      throw Object.assign(new Error("Cliente não encontrado."), {
        statusCode: 404,
      });
    }
    return { ok: true, deleted: true };
  },

  async listGruposCliente(user) {
    return IntegracaoRepository.listGruposCliente(
      user.tenant_id || user.company_id || null,
    );
  },

  async createGrupoCliente(user, payload) {
    const nome = String(payload?.nome || "").trim();
    if (!nome) {
      throw Object.assign(new Error("Nome do grupo é obrigatório."), {
        statusCode: 400,
      });
    }

    const tenantId = user.tenant_id || user.company_id || null;
    return IntegracaoRepository.createGrupoCliente({
      tenant_id: tenantId,
      company_id: user.company_id || null,
      nome,
      descricao: payload?.descricao ? String(payload.descricao).trim() : null,
      status: String(payload?.status || "ativo").trim() || "ativo",
    });
  },
};

module.exports = {
  ...IntegracaoService,
  normalizeClientePayload,
  buildDuplicateKey,
};
