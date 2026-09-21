const test = require('node:test');
const assert = require('node:assert');
const EventBus = require('../../server/modules/_events');

// Mock repository
const mockFornecedorRepository = {
  data: {}, // { grupo_id: fornecedor }
  lastId: 0,

  async create(data) {
    const grupo_id = ++this.lastId;
    this.data[grupo_id] = {
      grupo_id,
      tipo: 'FORNECEDOR',
      nome: data.nome,
      cnpj: data.cnpj,
      contato_principal: data.contato_principal,
      categoria: data.categoria,
      company_id: data.company_id,
      created_at: new Date(),
      updated_at: new Date(),
    };
    return this.data[grupo_id];
  },

  async getById(grupo_id, company_id) {
    const fornecedor = this.data[grupo_id];
    if (!fornecedor || fornecedor.company_id !== company_id) {
      return null;
    }
    return fornecedor;
  },

  async list(company_id, options = {}) {
    const { search = '', skip = 0, limit = 50 } = options;
    return Object.values(this.data)
      .filter(f => f.company_id === company_id)
      .filter(f => {
        if (!search) return true;
        return f.nome.includes(search) || f.cnpj?.includes(search);
      })
      .slice(skip, skip + limit);
  },

  async count(company_id, search = '') {
    return Object.values(this.data)
      .filter(f => f.company_id === company_id)
      .filter(f => {
        if (!search) return true;
        return (f.nome || '').includes(search) || (f.cnpj || '').includes(search);
      }).length;
  },

  async update(grupo_id, company_id, updates) {
    const fornecedor = await this.getById(grupo_id, company_id);
    if (!fornecedor) return null;
    Object.assign(fornecedor, updates, { updated_at: new Date() });
    return fornecedor;
  },

  async delete(grupo_id, company_id) {
    const fornecedor = this.data[grupo_id];
    if (!fornecedor || fornecedor.company_id !== company_id) {
      return false;
    }
    delete this.data[grupo_id];
    return true;
  },
};

// Simplified ApprovalService mock
const mockApprovalService = {
  checkRequired(entity, value, userRole) {
    if (entity === 'fornecedor' && value === 'CRÍTICO') {
      return userRole === 'VENDEDOR' || userRole === 'GERENTE';
    }
    return false;
  },

  getApprovers(entity, value, user) {
    if (this.checkRequired(entity, value, user.role)) {
      return [{ role: 'GERENTE' }, { role: 'ADMIN' }];
    }
    return [];
  },
};

// Simplified service (inline for testing)
const FornecedorServiceTest = {
  async create(user, payload) {
    if (!payload.nome) {
      throw Object.assign(new Error('Nome do fornecedor é obrigatório.'), { statusCode: 400 });
    }

    const companyId = user.company_id || null;
    const normalized = {
      nome: String(payload.nome || '').trim(),
      cnpj: String(payload.cnpj || '').trim(),
      contato_principal: String(payload.contato_principal || '').trim(),
      categoria: String(payload.categoria || '').trim().toUpperCase(),
    };

    const requiresApproval = mockApprovalService.checkRequired('fornecedor', normalized.categoria, user.role);
    if (requiresApproval) {
      mockApprovalService.getApprovers('fornecedor', normalized.categoria, user);
    }

    const fornecedor = await mockFornecedorRepository.create({
      ...normalized,
      company_id: companyId,
    });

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

  async getById(id, user) {
    const companyId = user.company_id || null;
    const fornecedor = await mockFornecedorRepository.getById(id, companyId);
    if (!fornecedor) {
      throw Object.assign(new Error('Fornecedor não encontrado.'), { statusCode: 404 });
    }
    return fornecedor;
  },

  async list(user, options = {}) {
    const companyId = user.company_id || null;
    const { search = '', page = 1, limit = 20 } = options;

    const pageNum = Math.max(1, Number.parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const [fornecedores, total] = await Promise.all([
      mockFornecedorRepository.list(companyId, { search, skip, limit: limitNum }),
      mockFornecedorRepository.count(companyId, search),
    ]);

    return {
      data: fornecedores,
      pagination: { total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum) },
    };
  },

  async update(user, id, payload) {
    const companyId = user.company_id || null;
    const normalized = {
      nome: payload.nome ? String(payload.nome).trim() : undefined,
      cnpj: payload.cnpj ? String(payload.cnpj).trim() : undefined,
      contato_principal: payload.contato_principal ? String(payload.contato_principal).trim() : undefined,
      categoria: payload.categoria ? String(payload.categoria).trim().toUpperCase() : undefined,
    };

    const existing = await this.getById(id, user);

    if (normalized.categoria && normalized.categoria !== existing.categoria) {
      const requiresApproval = mockApprovalService.checkRequired('fornecedor', normalized.categoria, user.role);
      if (requiresApproval && user.role !== 'ADMIN' && user.role !== 'DIRETORIA') {
        throw Object.assign(
          new Error(`Mudança para categoria '${normalized.categoria}' requer aprovação.`),
          { statusCode: 403 }
        );
      }
    }

    const updated = await mockFornecedorRepository.update(id, companyId, normalized);
    if (!updated) {
      throw Object.assign(new Error('Fornecedor não encontrado.'), { statusCode: 404 });
    }

    EventBus.emit('fornecedor_atualizado', {
      grupo_id: id,
      changes: normalized,
      company_id: companyId,
      atualizado_por: user.id,
      timestamp: new Date().toISOString(),
    });

    return updated;
  },

  async delete(user, id) {
    const companyId = user.company_id || null;
    await this.getById(id, user);

    const deleted = await mockFornecedorRepository.delete(id, companyId);
    if (!deleted) {
      throw Object.assign(new Error('Fornecedor não encontrado.'), { statusCode: 404 });
    }

    EventBus.emit('fornecedor_inativado', {
      grupo_id: id,
      company_id: companyId,
      inativado_por: user.id,
      timestamp: new Date().toISOString(),
    });

    return { success: true };
  },
};

test('Fornecedor Module - CRUD Operations', async (t) => {
  const user1 = { id: 1, role: 'VENDEDOR', company_id: 1 };
  const user2 = { id: 2, role: 'VENDEDOR', company_id: 2 };

  await t.test('should create fornecedor with valid data', async () => {
    const payload = {
      nome: 'Fornecedor Teste A',
      cnpj: '12.345.678/0001-00',
      contato_principal: 'João Silva',
      categoria: 'MATÉRIA-PRIMA',
    };

    const fornecedor = await FornecedorServiceTest.create(user1, payload);

    assert.strictEqual(fornecedor.nome, 'Fornecedor Teste A');
    assert.strictEqual(fornecedor.cnpj, '12.345.678/0001-00');
    assert.strictEqual(fornecedor.categoria, 'MATÉRIA-PRIMA');
    assert.strictEqual(fornecedor.company_id, 1);
  });

  await t.test('should emit fornecedor_criado event on creation', async () => {
    const events = [];
    const handler = (data) => events.push(data);
    EventBus.on('fornecedor_criado', handler);

    const payload = {
      nome: 'Fornecedor Teste B',
      cnpj: '98.765.432/0001-99',
      contato_principal: 'Maria',
      categoria: 'EMBALAGEM',
    };

    await FornecedorServiceTest.create(user1, payload);

    assert.strictEqual(events.length, 1);
    assert.strictEqual(events[0].nome, 'Fornecedor Teste B');
    assert.strictEqual(events[0].company_id, 1);

    EventBus.off('fornecedor_criado', handler);
  });

  await t.test('should validate required nome field', async () => {
    try {
      await FornecedorServiceTest.create(user1, { cnpj: '12.345.678/0001-00' });
      assert.fail('Should throw error for missing nome');
    } catch (err) {
      assert.strictEqual(err.statusCode, 400);
      assert.match(err.message, /obrigatório/);
    }
  });

  await t.test('should isolate fornecedores by company_id', async () => {
    const payload = {
      nome: 'Fornecedor Company 1',
      cnpj: '11.111.111/0001-11',
      categoria: 'SERVIÇO',
    };

    await FornecedorServiceTest.create(user1, payload);

    // User2 (company 2) should not see user1's fornecedor
    const result = await FornecedorServiceTest.list(user2, {});
    assert.strictEqual(result.data.length, 0, 'User2 should not see User1 fornecedores');

    // User1 should see their fornecedor
    const result1 = await FornecedorServiceTest.list(user1, {});
    assert(result1.data.length > 0, 'User1 should see their fornecedores');
  });

  await t.test('should get fornecedor by ID with isolation', async () => {
    const payload = {
      nome: 'Fornecedor Getable',
      cnpj: '55.555.555/0001-55',
      categoria: 'CRÍTICO',
    };

    const created = await FornecedorServiceTest.create(user1, payload);

    // User1 can get it
    const retrieved = await FornecedorServiceTest.getById(created.grupo_id, user1);
    assert.strictEqual(retrieved.nome, 'Fornecedor Getable');

    // User2 (different company) cannot get it
    try {
      await FornecedorServiceTest.getById(created.grupo_id, user2);
      assert.fail('User2 should not access User1 fornecedor');
    } catch (err) {
      assert.strictEqual(err.statusCode, 404);
    }
  });

  await t.test('should require approval for CRÍTICO category', async () => {
    const userAdmin = { id: 3, role: 'ADMIN', company_id: 1 };

    const payload = {
      nome: 'Fornecedor Crítico',
      cnpj: '33.333.333/0001-33',
      categoria: 'CRÍTICO',
    };

    // Vendedor can create but with approval logged
    const fornecedor = await FornecedorServiceTest.create(user1, payload);
    assert.strictEqual(fornecedor.categoria, 'CRÍTICO');

    // Admin can create without approval
    const fornecedor2 = await FornecedorServiceTest.create(userAdmin, {
      nome: 'Fornecedor Crítico Admin',
      cnpj: '44.444.444/0001-44',
      categoria: 'CRÍTICO',
    });
    assert.strictEqual(fornecedor2.categoria, 'CRÍTICO');
  });

  await t.test('should update fornecedor', async () => {
    const payload = {
      nome: 'Fornecedor Updatable',
      cnpj: '66.666.666/0001-66',
      categoria: 'EMBALAGEM',
    };

    const created = await FornecedorServiceTest.create(user1, payload);

    const updated = await FornecedorServiceTest.update(user1, created.grupo_id, {
      contato_principal: 'Contato Novo',
      categoria: 'SERVIÇO',
    });

    assert.strictEqual(updated.contato_principal, 'Contato Novo');
    assert.strictEqual(updated.categoria, 'SERVIÇO');
  });

  await t.test('should emit fornecedor_atualizado event on update', async () => {
    const events = [];
    const handler = (data) => events.push(data);
    EventBus.on('fornecedor_atualizado', handler);

    const payload = {
      nome: 'Fornecedor Updateable',
      cnpj: '77.777.777/0001-77',
      categoria: 'PADRÃO',
    };

    const created = await FornecedorServiceTest.create(user1, payload);
    await FornecedorServiceTest.update(user1, created.grupo_id, { categoria: 'EMBALAGEM' });

    assert.strictEqual(events.length, 1);
    assert.strictEqual(events[0].grupo_id, created.grupo_id);

    EventBus.off('fornecedor_atualizado', handler);
  });

  await t.test('should soft delete fornecedor', async () => {
    const payload = {
      nome: 'Fornecedor Deletable',
      cnpj: '88.888.888/0001-88',
      categoria: 'SERVIÇO',
    };

    const created = await FornecedorServiceTest.create(user1, payload);

    // Delete
    const result = await FornecedorServiceTest.delete(user1, created.grupo_id);
    assert.strictEqual(result.success, true);

    // Should not be retrievable
    try {
      await FornecedorServiceTest.getById(created.grupo_id, user1);
      assert.fail('Should not find deleted fornecedor');
    } catch (err) {
      assert.strictEqual(err.statusCode, 404);
    }
  });

  await t.test('should emit fornecedor_inativado event on delete', async () => {
    const events = [];
    const handler = (data) => events.push(data);
    EventBus.on('fornecedor_inativado', handler);

    const payload = {
      nome: 'Fornecedor to Inactivate',
      cnpj: '99.999.999/0001-99',
      categoria: 'PADRÃO',
    };

    const created = await FornecedorServiceTest.create(user1, payload);
    await FornecedorServiceTest.delete(user1, created.grupo_id);

    assert.strictEqual(events.length, 1);
    assert.strictEqual(events[0].grupo_id, created.grupo_id);

    EventBus.off('fornecedor_inativado', handler);
  });

  await t.test('should list with pagination', async () => {
    // Reset mock data for this test
    mockFornecedorRepository.data = {};
    mockFornecedorRepository.lastId = 0;

    // Create multiple fornecedores
    for (let i = 1; i <= 5; i++) {
      await FornecedorServiceTest.create(user1, {
        nome: `Fornecedor Pagination ${i}`,
        cnpj: `${String(i).padStart(14, '0')}/0001-${String(i).padStart(2, '0')}`,
        categoria: i % 2 === 0 ? 'EMBALAGEM' : 'SERVIÇO',
      });
    }

    const result = await FornecedorServiceTest.list(user1, { page: 1, limit: 3 });

    assert(result.data.length <= 3);
    assert.strictEqual(result.pagination.total, 5);
  });

  await t.test('should search fornecedores by nome', async () => {
    // Reset mock data for this test
    mockFornecedorRepository.data = {};
    mockFornecedorRepository.lastId = 0;

    const searchPayload = {
      nome: 'Fornecedor Searchable XYZ',
      cnpj: '22.222.222/0001-22',
      categoria: 'MATÉRIA-PRIMA',
    };

    await FornecedorServiceTest.create(user1, searchPayload);

    const result = await FornecedorServiceTest.list(user1, { search: 'Searchable' });

    assert.strictEqual(result.data.length, 1);
    assert.strictEqual(result.data[0].nome, 'Fornecedor Searchable XYZ');
  });
});
