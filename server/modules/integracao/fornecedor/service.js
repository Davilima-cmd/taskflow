const FornecedorRepository = require('./repository');
const ApprovalService = require('../../infraestrutura/approval/service');
const PricingEngine = require('../../infraestrutura/pricing/engine');
const EventBus = require('../../_events');
const AuditService = require('../../audit/service');
const { requireCompany } = require('../../../utils/tenant');

function normalizeFornecedorPayload(payload = {}) {
  return {
    nome: String(payload.nome || '').trim(),
    cnpj: String(payload.cnpj || '').trim(),
    contato_principal: String(payload.contato_principal || '').trim(),
    categoria: String(payload.categoria || '').trim().toUpperCase(),
  };
}

/** Categoria CRÍTICO exige aprovação de GERENTE+ (regra em approval/config.js). */
function assertCategoryApproval(categoria, user) {
  const { required, requiredRole } = ApprovalService.requiresApprovalForCategory(
    'fornecedor',
    categoria,
    user && user.role,
  );
  if (!required) return;

  throw Object.assign(
    new Error(
      `Fornecedor de categoria '${categoria}' exige aprovação de ${requiredRole} ou superior. Peça a um usuário autorizado para concluir o cadastro.`,
    ),
    { statusCode: 403 },
  );
}

const FornecedorService = {
  /**
   * Create fornecedor with approval logic
   */
  async create(user, payload) {
    const normalized = normalizeFornecedorPayload(payload);

    // Validation
    if (!normalized.nome) {
      throw Object.assign(new Error('Nome do fornecedor é obrigatório.'), {
        statusCode: 400,
      });
    }

    const companyId = requireCompany(user, 'cadastrar fornecedor');

    // Categoria CRÍTICO exige aprovação de GERENTE+
    assertCategoryApproval(normalized.categoria, user);

    // Create in repository
    const fornecedor = await FornecedorRepository.create({
      ...normalized,
      company_id: companyId,
    });

    await AuditService.record({
      company_id: companyId,
      user_id: user && user.id ? Number(user.id) : null,
      user_name: (user && (user.name || user.email)) || null,
      action: 'CREATE',
      entity: 'fornecedores',
      entity_id: fornecedor.grupo_id,
      module: 'integracao',
      new_values: {
        nome: fornecedor.nome,
        cnpj: fornecedor.cnpj,
        categoria: fornecedor.categoria,
      },
    });

    // Emit event
    EventBus.emit('fornecedor_criado', {
      grupo_id: fornecedor.grupo_id,
      nome: fornecedor.nome,
      cnpj: fornecedor.cnpj,
      categoria: fornecedor.categoria,
      company_id: companyId,
      criado_por: user.id,
      timestamp: new Date().toISOString(),
    });

    return fornecedor;
  },

  /**
   * Get fornecedor by ID
   */
  async getById(id, user) {
    const companyId = user.company_id || null;
    const fornecedor = await FornecedorRepository.getById(id, companyId);

    if (!fornecedor) {
      throw Object.assign(new Error('Fornecedor não encontrado.'), {
        statusCode: 404,
      });
    }

    return fornecedor;
  },

  /**
   * List fornecedores with pagination
   */
  async list(user, options = {}) {
    const companyId = user.company_id || null;
    const { search = '', page = 1, limit = 20 } = options;

    // Validate pagination
    const pageNum = Math.max(1, Number.parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const [fornecedores, total] = await Promise.all([
      FornecedorRepository.list(companyId, { search, skip, limit: limitNum }),
      FornecedorRepository.count(companyId, search),
    ]);

    return {
      data: fornecedores,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        pages: Math.ceil(total / limitNum),
      },
    };
  },

  /**
   * Update fornecedor
   */
  async update(user, id, payload) {
    const companyId = requireCompany(user, 'atualizar fornecedor');
    const normalized = normalizeFornecedorPayload(payload);

    // Get existing
    const existing = await this.getById(id, user);

    // Categoria CRÍTICO exige aprovação de GERENTE+
    if (normalized.categoria && normalized.categoria !== existing.categoria) {
      assertCategoryApproval(normalized.categoria, user);
    }

    // Update in repository
    const updated = await FornecedorRepository.update(id, companyId, normalized);

    if (!updated) {
      throw Object.assign(new Error('Fornecedor não encontrado.'), {
        statusCode: 404,
      });
    }

    // Emit event
    EventBus.emit('fornecedor_atualizado', {
      grupo_id: id,
      changes: normalized,
      company_id: companyId,
      atualizado_por: user.id,
      timestamp: new Date().toISOString(),
    });

    await AuditService.record({
      company_id: companyId,
      user_id: user && user.id ? Number(user.id) : null,
      user_name: (user && (user.name || user.email)) || null,
      action: 'UPDATE',
      entity: 'fornecedores',
      entity_id: id,
      module: 'integracao',
      old_values: {
        nome: existing.nome,
        cnpj: existing.cnpj,
        categoria: existing.categoria,
      },
      new_values: normalized,
    });

    return updated;
  },

  /**
   * Soft delete fornecedor
   */
  async delete(user, id) {
    const companyId = requireCompany(user, 'inativar fornecedor');

    // Verify exists
    await this.getById(id, user);

    // Delete
    const deleted = await FornecedorRepository.delete(id, companyId);

    if (!deleted) {
      throw Object.assign(new Error('Fornecedor não encontrado.'), {
        statusCode: 404,
      });
    }

    // Emit event
    EventBus.emit('fornecedor_inativado', {
      grupo_id: id,
      company_id: companyId,
      inativado_por: user.id,
      timestamp: new Date().toISOString(),
    });

    await AuditService.record({
      company_id: companyId,
      user_id: user && user.id ? Number(user.id) : null,
      user_name: (user && (user.name || user.email)) || null,
      action: 'DELETE',
      entity: 'fornecedores',
      entity_id: id,
      module: 'integracao',
    });

    return { success: true };
  },

  /**
   * Get table discount for fornecedor category
   * (Integrates with PricingEngine)
   */
  getTableDiscountByCategoria(categoria) {
    // Mapping: categoria -> discount %
    const categoryDiscounts = {
      'MATÉRIA-PRIMA': 0.05,
      'EMBALAGEM': 0.03,
      'SERVIÇO': 0.02,
      'CRÍTICO': 0.10,
      'PADRÃO': 0.0,
    };

    return categoryDiscounts[categoria] || 0.0;
  },
};

module.exports = {
  ...FornecedorService,
  normalizeFornecedorPayload,
};
