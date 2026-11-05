# 🏗️ Arquitetura ERP — Padrões e Componentes

**Versão:** 2.1  
**Data:** 23/10/2026  
**Status:** Consolidação técnica (Rodada 2) + Documentação sincronizada

---

## 0. 🗄️ Banco de dados — decisão definitiva

> **Banco de dados oficial: SQL Server via `mssql` (Azure SQL).**
> Referências a PostgreSQL em documentação histórica são resquício e não se aplicam.

- **Produto oficial do banco:** SQL Server (Azure SQL), dialect **T-SQL**, driver `mssql`.
- **Não migrar para PostgreSQL.** Não escrever código, driver, script ou dependência nova pensando em Postgres.
- O prompt-mestre original citava PostgreSQL por herança de texto genérico. As regras de fundo exigidas valem idênticas em SQL Server: integridade referencial, FKs, índices, constraints, transações, migrations versionadas, soft delete, isolamento por `company_id` e performance — muda apenas a sintaxe.
- Scripts legados em `server/database/migrations/*.js` e `server/database/seeds/defaultAdmin.js` estão em **PostgreSQL puro** (`SERIAL`, `ON CONFLICT`, `CREATE EXTENSION`) — são desconectados do boot, incompatíveis com T-SQL e estão preservados apenas como histórico em `server/database/migrations/legacy/`.
- Toda DDL nova nasce como migration T-SQL versionada em `server/database/migrations/NNN_*.sql`, aplicada pelo runner (`server/database/runMigrations.js`).
- Capa de compatibilidade: `server/db.js` mantém um tradutor limitado de SQL (`translateSql`) apenas para as queries legadas da aplicação que já usam sintaxe próxima de Postgres (`RETURNING`, `LIMIT`, `$1`) — isso é compatibilidade de leitura de código, **não** uma opção de banco alternativo.

---

## 1. Event-Driven Architecture

Módulos comunicam **exclusivamente via eventos**, nunca acessando repositório um do outro diretamente.

### Exemplo: Documento de Entrada Recebido

**Compras (origem do evento):**
```javascript
// 1. Criar documento de entrada no repositório
const docEntrada = await docEntradaRepository.create({
  id: 123,
  numero: 'DE-2026-001',
  fornecedor_id: 5,
  produto_id: 10,
  quantidade: 100,
  preco_unitario: 10.50,
  company_id: 1
});

// 2. Emitir evento para que outros módulos reajam
const eventBus = require('../_events');
eventBus.emit('documento_entrada_recebido', {
  doc_id: docEntrada.id,
  empresa_id: docEntrada.company_id,
  produto_id: docEntrada.produto_id,
  quantidade: docEntrada.quantidade,
  preco_unitario: docEntrada.preco_unitario
});
```

**Estoque (listener do evento):**
```javascript
// Na inicialização do módulo estoque
const eventBus = require('../../_events');

eventBus.on('documento_entrada_recebido', async (payload) => {
  console.log('📥 Estoque recebeu evento de entrada:', payload);
  
  // Criar movimento de estoque (imutável)
  await movimentoEstoqueRepository.create({
    tipo: 'entrada',
    produto_id: payload.produto_id,
    armazem_id: 1, // Armazém padrão
    quantidade: payload.quantidade,
    preco_unitario: payload.preco_unitario,
    documento_referencia_id: payload.doc_id,
    data_movimento: new Date(),
    company_id: payload.empresa_id
  });
  
  console.log('✅ Movimento de estoque criado');
});

// Financeiro também escuta (contas a receber)
eventBus.on('documento_entrada_recebido', async (payload) => {
  // Criar conta a pagar (será feito em módulo financeiro)
  console.log('💰 Financeiro: será adicionada conta a pagar');
});
```

### Vantagens
- ✅ **Desacoplamento:** Compras não conhece Estoque
- ✅ **Escalabilidade:** Novo listener (ex: Audit) sem alterar origem
- ✅ **Replay:** Possibilita recuperação via replay de eventos
- ✅ **Auditoria:** Trail completo de eventos

### Padrão de Uso

```javascript
// EMITIR evento (ao criar/atualizar/deletar algo importante)
const eventBus = require('../_events');
eventBus.emit('evento_nome', {
  id: entity.id,
  company_id: entity.company_id,
  // Dados relevantes para listeners
});

// ESCUTAR evento (ao inicializar módulo)
eventBus.on('evento_nome', async (payload) => {
  // Reagir ao evento
});
```

---

## 2. Approval Pattern (Motor de Aprovação)

Entidades que requerem aprovação usam camada genérica configurável.

### Configuração (Por Entidade e Valor)

```javascript
// server/modules/infraestrutura/approval/config.js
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

### Uso no Fluxo

**1. Criar entidade:**
```javascript
const solicitation = await solicitacaoService.create({
  numero: 'SC-2026-001',
  fornecedor_id: 5,
  valor: 15000,
  created_by: user.id,
  company_id: user.company_id
});
```

**2. Verificar se requer aprovação:**
```javascript
const approval = require('../../modules/infraestrutura/approval/service');

const requiresApproval = await approval.checkRequired(
  'solicitacao_compra',
  solicitation.valor,
  user.role,
  user.company_id
);

if (requiresApproval) {
  // Marcar como pendente
  await solicitacaoService.markPending(solicitation.id);
  
  // Notificar aprovadores
  const approvers = await approval.getApprovers(
    'solicitacao_compra',
    solicitation.valor,
    user.company_id
  );
  
  approvers.forEach(approver => {
    console.log(`📧 Notificar ${approver.email} para aprovação`);
  });
  
  return {
    status: 'pending_approval',
    message: `Aguardando aprovação de ${approvers.length} pessoas`,
    approvers: approvers.map(a => ({ id: a.id, name: a.name, email: a.email }))
  };
}

// Aprovação automática se usuário tem poder suficiente
await solicitacaoService.markApproved(solicitation.id, user.id);
return { status: 'approved' };
```

**3. Aprovar/Rejeitar:**
```javascript
// Aprovador rejeita
await approval.markRejected(
  'solicitacao_compra',
  solicitation.id,
  approver.id,
  'Fora de budget trimestral'
);
```

### Hierarchy Example
```
VENDEDOR (1)
  ↓ (só vê suas próprias solicitações)
GERENTE (2)
  ↓ (aprova até 20k)
ADMIN (3)
  ↓ (aprova até 100k)
DIRETORIA (4)
  ↓ (aprova qualquer valor)
```

---

## 3. Pricing Pattern (Motor de Preços)

Centraliza toda lógica de precificação (venda, compra, desconto, quantidade).

### Exemplo de Cálculo

```javascript
const pricing = require('../../modules/infraestrutura/pricing/engine');

// Cenário: Venda a cliente com desconto por quantidade
const result = await pricing.calculate({
  productId: 10,           // Produto
  quantity: 150,           // Quantidade (aplica desconto de quantidade)
  customerId: 5,           // Cliente (pode ter tabela de preço)
  companyId: 1,
  context: 'venda'         // ou 'compra'
});

// Retorna:
{
  basePrice: 100.00,           // Preço unitário base
  tableDiscount: 0.10,         // -10% por tabela de preço do cliente
  quantityDiscount: 0.05,      // -5% por quantidade >= 100
  totalDiscount: 0.14,         // Desconto combinado
  finalPrice: 86.00,           // 100 * (1 - 0.14)
  total: 12900.00,             // 86 * 150
  rulesApplied: [
    'basePrice',
    'tableDiscount',
    'quantityDiscount'
  ]
}
```

### Suporte a Múltiplos Contextos

**Venda:**
- Tabela de preço do cliente
- Desconto por quantidade
- Desconto por promoção (data)
- Desconto comercial (negociação)

**Compra:**
- Preço do fornecedor
- Desconto fornecedor (quantidade, contrato)
- Encargos (frete, imposto)

---

## 4. State Machine Pattern (Ciclo de Vida)

Entidades complexas (Solicitação → Ordem → Documento) transitam por estados definidos.

### Exemplo: Compras

```
DRAFT (criado)
  ↓ (validar) → ERROR (rejeitado)
  ↓ (submeter)
PENDING_APPROVAL (aguardando)
  ↓ (rejeitar) → REJECTED
  ↓ (aprovar)
APPROVED (aprovado)
  ↓ (gerar ordem)
ORDERED (ordem criada)
  ↓ (receber)
RECEIVED (documento entrada criado)
  ↓ (faturar)
INVOICED (nota fiscal)
  ↓ (fechar)
CLOSED
```

**Transições seguras:**
```javascript
async function transitionTo(solicitacao, newStatus, userId) {
  const allowedTransitions = {
    'DRAFT': ['PENDING_APPROVAL', 'ERROR'],
    'PENDING_APPROVAL': ['APPROVED', 'REJECTED'],
    'APPROVED': ['ORDERED'],
    'ORDERED': ['RECEIVED'],
    'RECEIVED': ['INVOICED'],
    'INVOICED': ['CLOSED']
  };
  
  if (!allowedTransitions[solicitacao.status].includes(newStatus)) {
    throw new Error(`Cannot transition from ${solicitacao.status} to ${newStatus}`);
  }
  
  await solicitacaoRepository.update(solicitacao.id, {
    status: newStatus,
    updated_at: new Date(),
    updated_by: userId
  });
  
  return solicitacao;
}
```

---

## 5. Multi-Tenant Isolation

**Regra de ouro:** Todo filtro de query inclui `company_id`.

### Query Pattern
```javascript
// ❌ ERRADO: Sem company_id
const products = await query('SELECT * FROM products WHERE id = $1', [productId]);

// ✅ CORRETO: Com company_id
const products = await query(
  'SELECT * FROM products WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL',
  [productId, companyId]
);

// ✅ CORRETO: Repository ajuda
class ProductRepository {
  async getById(productId, companyId) {
    return this.query(
      'SELECT * FROM products WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL',
      [productId, companyId]
    );
  }
}
```

### Middleware para Garantir company_id
```javascript
async function companyIdMiddleware(req, res, next) {
  // Extrair company_id do JWT
  req.companyId = req.user.company_id;
  
  // Validar parâmetro se fornecido
  if (req.body.company_id && req.body.company_id !== req.companyId) {
    return res.status(403).json({ error: 'Cannot access other tenant' });
  }
  
  next();
}

// Usar em routes
app.post('/api/pedidos', requireAuth, companyIdMiddleware, (req, res) => {
  req.body.company_id = req.companyId; // Força company_id correto
});
```

---

## 6. Auditoria (Implementado via Middleware)

Toda criação/atualização/deleção é registrada automaticamente.

```javascript
// Middleware automático
async function auditMiddleware(req, res, next) {
  const originalJson = res.json.bind(res);
  
  res.json = function(data) {
    if (req.method === 'POST' && res.statusCode === 201) {
      // Registrar criação
      auditRepository.create({
        action: 'CREATE',
        entity_type: 'solicitacao_compra',
        entity_id: data.id,
        user_id: req.user.id,
        company_id: req.user.company_id,
        changes: data,
        timestamp: new Date()
      });
    }
    return originalJson(data);
  };
  
  next();
}
```

---

## 📋 Checklist de Implementação

Cada novo módulo deve:
- [ ] Usar `company_id` em todas as queries
- [ ] Emitir eventos para outros módulos
- [ ] Usar motor de aprovação se necessário
- [ ] Usar motor de preços se necessário
- [ ] Implementar state machine para ciclos
- [ ] Ter testes de multi-tenant
- [ ] Ter testes de regressão
- [ ] Ter documentação de API

---

## 📚 Referências

- `server/modules/infraestrutura/approval/` — Motor de Aprovação
- `server/modules/infraestrutura/pricing/` — Motor de Preços
- `server/modules/_events.js` — Event Bus
- `server/modules/_migrations.js` — Migrações versionadas

---

## 📝 Notas da Versão 2.1

- Sincronização de toda documentação `.md` do projeto (README, PLANO, P2_ROADMAP, API_CONTRACT, SEMANA_1, SEMANA_2, RESUMO_EXECUTIVO, SESSION_SUMMARY)
- Test counts atualizados (23→85 testes)
- Status de implementação alinhado: P0 Infrastructure ✅, Integração ✅, PDV Refactor ✅
- Riscos mitigados: Multi-tenant FK, PDV coupling, Schema fragmentado
- Timeline ajustada: 12→10 semanas restantes

