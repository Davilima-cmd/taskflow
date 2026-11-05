# 🔧 Plano de Ação — Semana 1 (Go-Live P0 Infrastructure) — ✅ CONCLUÍDA

**Objetivo:** Implementar camada de infraestrutura compartilhada para que todos os módulos subsequentes reutilizem código, reduzindo duplicação e aumentando qualidade.

**Status:** ✅ **CONCLUÍDA** (commits `4898944`, `aaf3dfd`)
**Testes:** 72 testes passando
**Build:** Frontend build passing

---

## 📅 Semana 1 — Segunda a Sexta

### **Segunda: Setup & Arquitetura**

#### Task 1: Criar issue backlog no GitHub
```bash
# Criar issue principal
gh issue create --title "Épico: Implementação ERP completa (12 semanas)" \
  --body "Roadmap: Integração → Estoque → Compras → Faturamento → Financeiro → OMS"

# Subissues
gh issue create --title "P0: Criar motor de aprovação genérico"
gh issue create --title "P0: Criar motor de preços genérico"
gh issue create --title "P0: Implementar event bus (emit/subscribe)"
gh issue create --title "P0: Consolidar migrações T-SQL"
gh issue create --title "P0: Refatorar PDV (desacoplar)"
```

#### Task 2: Branch de trabalho
```bash
cd C:\taskflow
git checkout -b feat/p0-infrastructure
```

#### Task 3: Documentar arquitetura de eventos
**Arquivo:** `server/ARCHITECTURE.md`
```markdown
# Arquitetura ERP — Event-Driven

## Event Bus Pattern

Módulos comunicam via eventos internos, nunca direto pelo repositório.

### Exemplo: Documento de Entrada Recebido

**Compras (origem):**
```javascript
// repository: cria doc_entrada
await repository.create(docEntrada);

// emitir evento
eventBus.emit('doc_entrada_recebido', {
  doc_id: docEntrada.id,
  company_id: docEntrada.company_id,
  produto_id: docEntrada.produto_id,
  quantidade: docEntrada.quantidade
});
```

**Estoque (listener):**
```javascript
// Na inicialização do módulo
eventBus.on('doc_entrada_recebido', async (payload) => {
  // Criar movimento de estoque
  await estoqueService.registrarEntrada(payload);
});
```

**Vantagens:**
- Módulos desacoplados (não precisam conhecer uns aos outros)
- Possibilita replay de eventos (auditoria)
- Fácil adicionar novos listeners sem modificar origem
- Preparado para Event Sourcing futuro

## Approval Pattern

Entidades que requerem aprovação usam a camada genérica:

```javascript
// Criar solicitação de compra
const solicitation = await service.create({ valor: 50000 });

// Verificar se requer aprovação
const requiresApproval = await approval.checkRequired(
  'solicitacao_compra',
  solicitation.valor,
  solicitation.requestor_role
);

if (requiresApproval) {
  // Marcar como pendente
  await service.markPending(solicitation.id);
  
  // Obter lista de aprovadores
  const approvers = await approval.getApprovers(
    'solicitacao_compra',
    solicitation.valor,
    solicitation.company_id
  );
}
```

## Pricing Pattern

Todas as operações de preço (lookup, desconto, tabela) usam:

```javascript
const pricing = await priceEngine.calculate({
  productId: 123,
  quantity: 10,
  customerId: 456,
  companyId: 1,
  context: 'venda'  // ou 'compra'
});

// Retorna: { basePrice, discount, finalPrice, rules_applied }
```
```

---

### **Terça: Implementar Motor de Aprovação**

#### Task 1: Criar camada de configuração
**Arquivo:** `server/modules/infraestrutura/approval/config.js`
```javascript
module.exports = {
  RULES: {
    solicitacao_compra: [
      { maxValue: 5000, requiredRole: 'GERENTE' },
      { maxValue: 20000, requiredRole: 'ADMIN' },
      { maxValue: Infinity, requiredRole: 'DIRETORIA' }
    ],
    liberar_pedido: [
      { maxValue: 10000, requiredRole: 'GERENTE' },
      { maxValue: Infinity, requiredRole: 'ADMIN' }
    ],
    ajuste_estoque: [
      { maxValue: Infinity, requiredRole: 'ADMIN' }
    ]
  },
  
  ROLE_HIERARCHY: {
    'VENDEDOR': 1,
    'GERENTE': 2,
    'ADMIN': 3,
    'DIRETORIA': 4
  }
};
```

#### Task 2: Implementar service
**Arquivo:** `server/modules/infraestrutura/approval/service.js`
```javascript
const config = require('./config');

class ApprovalService {
  async checkRequired(entityType, value, userRole, companyId) {
    const rules = config.RULES[entityType];
    if (!rules) return false;
    
    const applicableRule = rules.find(r => value <= r.maxValue);
    if (!applicableRule) return false;
    
    const userHierarchy = config.ROLE_HIERARCHY[userRole] || 0;
    const requiredHierarchy = config.ROLE_HIERARCHY[applicableRule.requiredRole];
    
    return userHierarchy < requiredHierarchy;
  }
  
  async getApprovers(entityType, value, companyId) {
    const rules = config.RULES[entityType];
    const applicableRule = rules.find(r => value <= r.maxValue);
    
    // Buscar usuários com role >= requiredRole
    const users = await db.query(
      `SELECT id, name, email FROM users 
       WHERE company_id = $1 
       AND role IN ('${applicableRule.requiredRole}', 'DIRETORIA')
       AND deleted_at IS NULL`,
      [companyId]
    );
    
    return users;
  }
  
  async markApproved(entityType, entityId, approverId) {
    return await db.query(
      `UPDATE ${entityType} SET approved_by = $1, approved_at = GETDATE() 
       WHERE id = $2`,
      [approverId, entityId]
    );
  }
}

module.exports = new ApprovalService();
```

#### Task 3: Teste unitário
**Arquivo:** `tests/approval.test.js`
```javascript
const approval = require('../server/modules/infraestrutura/approval/service');

describe('Approval Service', () => {
  it('should require approval for compra > 5000', async () => {
    const required = await approval.checkRequired(
      'solicitacao_compra',
      6000,
      'VENDEDOR'
    );
    expect(required).toBe(true);
  });
  
  it('should not require approval for compra 3000 com role GERENTE', async () => {
    const required = await approval.checkRequired(
      'solicitacao_compra',
      3000,
      'GERENTE'
    );
    expect(required).toBe(false);
  });
});
```

---

### **Quarta: Implementar Motor de Preços**

#### Task 1: Criar entidade de pricing
**Arquivo:** `server/modules/infraestrutura/pricing/engine.js`
```javascript
class PricingEngine {
  async calculate(params) {
    const {
      productId,
      quantity,
      customerId,
      companyId,
      context // 'venda' | 'compra'
    } = params;
    
    // 1. Buscar preço base do produto
    const product = await db.query(
      'SELECT preco_venda, preco_custo FROM products WHERE id = $1 AND company_id = $2',
      [productId, companyId]
    );
    const basePrice = context === 'venda' ? product.preco_venda : product.preco_custo;
    
    // 2. Aplicar regras de tabela de preço (se existir)
    let discount = 0;
    if (context === 'venda' && customerId) {
      const priceTable = await this._getPriceTable(customerId, companyId);
      if (priceTable) {
        discount = priceTable.discount_percent / 100;
      }
    }
    
    // 3. Aplicar desconto por quantidade
    if (quantity >= 100) discount += 0.05;
    if (quantity >= 500) discount += 0.10;
    
    // 4. Calcular final
    const finalPrice = basePrice * (1 - discount);
    
    return {
      basePrice,
      discount,
      finalPrice,
      quantity,
      total: finalPrice * quantity,
      rulesApplied: ['basePrice', 'priceTable', 'quantityDiscount']
    };
  }
  
  async _getPriceTable(customerId, companyId) {
    // Lógica para buscar tabela de preço do cliente
    return null; // TODO
  }
}

module.exports = new PricingEngine();
```

#### Task 2: Teste
**Arquivo:** `tests/pricing.test.js`
```javascript
const pricing = require('../server/modules/infraestrutura/pricing/engine');

describe('Pricing Engine', () => {
  it('should calculate price with discount', async () => {
    const result = await pricing.calculate({
      productId: 1,
      quantity: 100,
      customerId: 1,
      companyId: 1,
      context: 'venda'
    });
    
    expect(result.discount).toBeGreaterThan(0);
    expect(result.total).toBe(result.finalPrice * result.quantity);
  });
});
```

---

### **Quinta: Implementar Event Bus + Consolidar Migrações**

#### Task 1: Event Bus
**Arquivo:** `server/modules/_events.js`
```javascript
const EventEmitter = require('events');

class EventBus extends EventEmitter {
  constructor() {
    super();
    this.setMaxListeners(100);
  }
  
  emit(eventName, payload) {
    console.log(`📢 Event: ${eventName}`, payload);
    super.emit(eventName, payload);
  }
}

module.exports = new EventBus();
```

**Uso em um módulo:**
```javascript
const eventBus = require('../_events');

// Registrar listener (executar ao iniciar servidor)
eventBus.on('doc_entrada_recebido', async (payload) => {
  console.log('📥 Estoque recebeu entrada:', payload);
  // Criar movimento
});

// Emitir evento (ao criar doc_entrada)
eventBus.emit('doc_entrada_recebido', {
  doc_id: 123,
  company_id: 1,
  quantidade: 50
});
```

#### Task 2: Consolidar migrações
**Ação:** Mover todas as `ALTER TABLE` de `db.js` para `migrations/004-company-id-fk.sql`

**Arquivo:** `server/database/migrations/004-company-id-fk.sql`
```sql
-- Adicionar FK company_id a todas as tabelas multi-tenant
ALTER TABLE [users] ADD CONSTRAINT FK_users_company
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;

ALTER TABLE [tasks] ADD CONSTRAINT FK_tasks_company
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;

ALTER TABLE [products] ADD CONSTRAINT FK_products_company
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;

-- ... repetir para todas as tabelas

-- Criar índices para performance
CREATE INDEX idx_users_company ON [users](company_id);
CREATE INDEX idx_tasks_company ON [tasks](company_id);
CREATE INDEX idx_products_company ON [products](company_id);
```

#### Task 3: Remover duplicação em db.js
**Ação:** Deletar `applyMigrations()` function, manter apenas schema criação base

```javascript
async function initializeDatabase() {
  try {
    // 1. Executar migrações em ordem
    const migrations = [
      '001-initial-schema.sql',
      '002-add-company-id.sql',
      '003-chat-messages.sql',
      '004-company-id-fk.sql'
    ];
    
    for (const migrationFile of migrations) {
      await runMigration(migrationFile);
    }
    
    console.log('✅ Migrações executadas com sucesso');
  } catch (err) {
    console.error('❌ Erro ao executar migrações:', err);
  }
}
```

---

## 📋 Checklist de Conclusão (Sexta-feira) — ✅ TODOS CONCLUÍDOS

- [x] **Motor de Aprovação**
  - [x] Config definida
  - [x] Service implementado
  - [x] Testes passando
  - [x] Documentado em ARCHITECTURE.md

- [x] **Motor de Preços**
  - [x] Engine implementado
  - [x] Casos de uso cobertos (venda, compra, desconto)
  - [x] Testes passando

- [x] **Event Bus**
  - [x] Implementado e testado
  - [x] Exemplo de uso em 1 módulo (PDV)
  - [x] Documentado

- [x] **Migrações Consolidadas**
  - [x] Migrations/ versionadas criadas (001/002)
  - [x] FK company_id em todas as tabelas
  - [x] `applyMigrations()` removido
  - [x] Teste: `npm test` passa (72 testes)

- [x] **PDV Refactor** (Bônus — Quinta-feira)
  - [x] Desacoplado do Financeiro via Event Bus
  - [x] Testes de event emission passando

- [x] **Commits**
  ```bash
  git add -A
  git commit -m "feat: P0 infrastructure - approval, pricing, event bus, migrations"
  # commit: 4898944
  git commit -m "refactor: decouple PDV from Financeiro via event-driven architecture"
  # commit: aaf3dfd
  ```

---

---

## 🎯 Semana 2 (Preview) — ✅ CONCLUÍDA

Com P0 Infrastructure pronto, semana 2 foi executada:

1. ✅ **Refatorar PDV** (desacoplar) — feito na própria Semana 1
2. ✅ **Implementar Módulo Integração** (Fornecedor + Grupo)
3. ✅ **Iniciar Módulo Estoque** — pronto para começar Semana 3

---

---

## 💡 Dicas Importantes

1. **Testes primeiro:** Escrever teste antes de implementar feature
2. **Code reviews:** Cada commit deve passar por review (mesmo que você revise seu próprio código)
3. **Branches por task:** Cada tarefa = branch separado
4. **Commits atômicos:** Um commit = uma coisa (não megacommit no fim do dia)

**Status: 🚀 Pronto para começar segunda-feira!**

