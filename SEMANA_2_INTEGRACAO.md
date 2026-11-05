# Semana 2: Módulo Integração (Fornecedor + Grupo Genérico) — ✅ CONCLUÍDA

## Objetivo
Implementar a camada genérica de Integração que suporta Fornecedores e Grupos polimórficos, preparando o terreno para futuros módulos de integração (Clientes, Transportadoras, etc).

**Status:** ✅ Concluída (commit `61d587e`)
**Testes:** 85 testes passando (12 cenários de fornecedor + 72 P0)
**Build:** Frontend build passing

## Arquitetura

### Padrão Polimórfico (Grupo Genérico)
```
grupos (polimórfico)
├── id (PK)
├── tipo (VARCHAR) → 'FORNECEDOR', 'CLIENTE', 'TRANSPORTADORA'
├── nome
├── company_id (FK, NOT NULL)
└── deleted_at (soft delete)

grupo_fornecedor (especializado)
├── grupo_id (FK → grupos.id)
├── cnpj (único por company_id)
├── contato_principal
├── categoria
```

### Fluxo de Criação
1. User envia POST /api/integracao/fornecedor
2. Controller valida entrada + extrai company_id
3. Service:
   - Insere em `grupos` com tipo='FORNECEDOR'
   - Insere em `grupo_fornecedor` com especialização
   - Emite evento 'fornecedor_criado' → EventBus
4. Qualquer módulo (Compras, PDV) se inscreve em 'fornecedor_criado'

### Eventos Emitidos
- `fornecedor_criado` → { grupo_id, cnpj, nome, company_id, timestamp }
- `fornecedor_atualizado` → { grupo_id, changes, company_id, timestamp }
- `fornecedor_inativado` → { grupo_id, company_id, timestamp }

## Implementação

### 1. Migration 005: Grupos Base + Especialização Fornecedor
**File:** server/database/migrations/005-integracao-module.sql

```sql
-- Polimórfico base
CREATE TABLE grupos (
  id INT PRIMARY KEY IDENTITY(1,1),
  tipo VARCHAR(50) NOT NULL,  -- 'FORNECEDOR', 'CLIENTE', 'TRANSPORTADORA'
  nome VARCHAR(255) NOT NULL,
  company_id BIGINT NOT NULL,
  created_at DATETIME DEFAULT GETDATE(),
  updated_at DATETIME DEFAULT GETDATE(),
  deleted_at DATETIME NULL,
  FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT chk_tipo CHECK (tipo IN ('FORNECEDOR', 'CLIENTE', 'TRANSPORTADORA')),
  CONSTRAINT uq_nome_company_tipo UNIQUE (nome, company_id, tipo, deleted_at)
);
CREATE INDEX idx_grupos_company ON grupos(company_id);
CREATE INDEX idx_grupos_tipo ON grupos(tipo, deleted_at);

-- Especialização Fornecedor
CREATE TABLE grupo_fornecedor (
  id INT PRIMARY KEY IDENTITY(1,1),
  grupo_id INT NOT NULL UNIQUE,
  cnpj VARCHAR(20),
  contato_principal VARCHAR(255),
  categoria VARCHAR(100),
  created_at DATETIME DEFAULT GETDATE(),
  updated_at DATETIME DEFAULT GETDATE(),
  FOREIGN KEY (grupo_id) REFERENCES grupos(id) ON DELETE CASCADE
);
CREATE INDEX idx_grupo_fornecedor_group ON grupo_fornecedor(grupo_id);
```

### 2. Repository Layer
**File:** server/modules/integracao/fornecedor/repository.js

```javascript
async createFornecedor(data) {
  // Transação: insert grupos + grupo_fornecedor
}

async getFornecedor(id, companyId) {
  // JOIN grupos + grupo_fornecedor
}

async listFornecedores(companyId, { search, skip, limit }) {
  // WHERE company_id AND deleted_at IS NULL
}

async updateFornecedor(id, companyId, updates) {
  // UPDATE grupos + grupo_fornecedor
}

async inactivateFornecedor(id, companyId) {
  // UPDATE deleted_at (soft delete)
}
```

### 3. Service Layer
**File:** server/modules/integracao/fornecedor/service.js

Uses:
- ApprovalService (check if grupo creation requires approval)
- PricingEngine (table discount lookup by fornecedor category)
- EventBus (emit fornecedor_* events)

```javascript
async createFornecedor(user, payload) {
  // validate
  // check approval (if value > threshold)
  // repository.createFornecedor()
  // EventBus.emit('fornecedor_criado', ...)
}

async updateFornecedor(user, id, payload) {
  // check approval
  // repository.updateFornecedor()
  // EventBus.emit('fornecedor_atualizado', ...)
}
```

### 4. Controller + Routes
**Files:**
- server/modules/integracao/fornecedor/controller.js
- server/modules/integracao/fornecedor/routes.js

Routes:
```
POST   /api/integracao/fornecedor           → createFornecedor
GET    /api/integracao/fornecedor/:id       → getFornecedor
GET    /api/integracao/fornecedor           → listFornecedores (paginated, search)
PATCH  /api/integracao/fornecedor/:id       → updateFornecedor
DELETE /api/integracao/fornecedor/:id       → inactivateFornecedor (soft delete)
```

### 5. Tests
**File:** tests/integracao/fornecedor.test.js

Scenarios:
- Create: valid fornecedor, duplicate CNPJ per company, missing fields
- Read: get by ID (company isolation), list with search/pagination
- Update: CNPJ/name changes, soft delete
- Events: fornecedor_criado, fornecedor_atualizado, fornecedor_inativado
- Approval: high-value fornecedor requires manager sign-off

## Approval Logic (Integrated)

**Trigger:** Fornecedor creation with category = "CRÍTICO" or initial spend forecast > $50k
**Required Role:** GERENTE or higher
**Auto-approval:** ADMIN/DIRETORIA

Config entry in approval/config.js:
```javascript
{
  entity: 'fornecedor',
  valueThreshold: 50000,
  requiredRole: 'GERENTE',
  criticalCategory: ['MATÉRIA-PRIMA', 'CRÍTICO'],
}
```

## Pricing Integration

When PdvService/ComprasService loads a fornecedor, they check for **category-based discount**:
```javascript
const fornecedor = await fornecedorService.getFornecedor(id, companyId);
const tableDiscount = pricingEngine.getTableDiscount(fornecedor.categoria);
// Apply to all items from this fornecedor
```

## Timeline (Semana 2)

- **Segunda:** Migration 005, Repository, Service
- **Terça:** Controller + Routes, integration with Approval + Pricing
- **Quarta:** Tests + event validation
- **Quinta:** Merge to main + P2 cleanup

## Success Criteria

- [x] Polimórfico grupos table with FK + indices
- [x] Especialização grupo_fornecedor
- [x] CRUD operations working (isolation by company_id + soft delete)
- [x] Event emission on all state changes
- [x] Approval checks integrated
- [x] Pricing table lookups working
- [x] All tests passing (12+ test cases, 85 testes totais)
- [x] Client build passing
- [x] Merge to main (commit `61d587e`)

## Known Constraints

- No file upload for FE (CNPJ validation only textual for now)
- No WebSocket sync for fornecedor list (REST polling only, can add later)
- Grupo polimorphism doesn't support custom fields per type yet (future: JSON column)

---
**Status: ✅ CONCLUÍDA** (Semana 2 finalizada - commit `61d587e`)
