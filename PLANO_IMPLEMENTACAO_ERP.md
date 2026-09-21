# 🚀 Plano de Implementação ERP — Análise de Viabilidade

**Data:** 2026-09-21  
**Stack:** Node.js + Express + Azure SQL + React 18  
**Status Atual:** MVP Early Production (50% de módulos)

---

## 📊 Matriz de Viabilidade: Plano ERP vs. Sistema Atual

### Legendas
- ✅ = Pronto agora
- ⚠️ = Requer 1-2 semanas  
- 🔧 = Requer 2-4 semanas (refatoração maior)
- ❌ = Não existe, nova implementação (3+ semanas)

---

## 1. Épico 1 — Módulo Integração (Cadastros Base)

**Plano requer:** Cliente, Fornecedor, Colaborador, Grupo, Contato, Mensagens Padrão

| Entidade | Status Atual | Viabilidade | Esforço | Dependências |
|----------|-------------|------------|---------|--------------|
| **Cliente** | Existe em `server/modules/` | ✅ CRUD pronto | **1 dia** | Nenhuma |
| **Fornecedor** | Não mapeado em módulo | ⚠️ Criar novo | **2 dias** | Cliente (modelo base) |
| **Colaborador / Vendedor** | Existe `vendedores/` | ✅ CRUD pronto | **1 dia** | Nenhuma |
| **Grupo (Cliente/Fornecedor/Vendedor)** | Não existe | 🔧 Criar genérico | **3 dias** | Modelo polimórfico |
| **Contato** | Schema sim, CRUD não | ⚠️ Criar routes/service | **2 dias** | Nenhuma |
| **Mensagens Padrão** | Não existe | ⚠️ Schema + CRUD | **1 dia** | Nenhuma |

**Resultado esperado:** ✅ **Módulo Integração 100% em 10 dias**

**Ação imediata:**
```bash
# 1. Consolidar schema de Integração
server/database/migrations/004-integracao-module.sql
  - CREATE TABLE fornecedores (...)
  - CREATE TABLE grupo_clientes, grupo_fornecedores (...)
  - CREATE TABLE contatos (...)
  - CREATE TABLE mensagens_padrao (...)

# 2. Implementar módulo genérico Grupo
server/modules/integracao/grupo/entity.js    # Polimórfico
server/modules/integracao/grupo/repository.js

# 3. Criar rotas de fornecedor/contato
server/modules/integracao/fornecedor/routes.js
server/modules/integracao/contato/routes.js
```

---

## 2. Épico 2 — Módulo Estoque

**Plano requer:** Produto, Modelo grade, Grupo de produto, Precificação em lote, Armazém, Transferência, Saldo inicial

| Entidade | Status Atual | Viabilidade | Esforço | Dependências |
|----------|-------------|------------|---------|--------------|
| **Produto** | CRUD existe | ✅ Pronto | **0 dias** | Nenhuma |
| **Grupo de Produto** | Exists `category`, não como tabela | ⚠️ Consolidar | **1 dia** | Nenhuma |
| **Modelo Grade (P/M/G/Cor)** | Não existe | 🔧 Criar schema + lógica | **4 dias** | Produto |
| **Armazém** | Não existe | ⚠️ Schema + CRUD | **2 dias** | Nenhuma |
| **Movimento de Estoque (log imutável)** | ❌ Não existe | 🔧 Criar event-sourcing | **5 dias** | Produto + Armazém |
| **Transferência entre Armazém** | Não existe | ⚠️ Caso especial movimento | **2 dias** | Movimento |
| **Precificação em Lote** | Schema sim, não implementado | ⚠️ Criar motor | **3 dias** | Produto |
| **Saldo Inicial (carga)** | Não existe | ⚠️ Job + API | **1 dia** | Movimento |

**Resultado esperado:** ⚠️ **Módulo Estoque 80% em 18 dias** (modelo grade é opcional para MVP)

**Risco crítico:** 
- Saldo de estoque atualmente é campo direto em `products.stock` — deve virar derivado do histórico de movimentos
- Refatoração disruptiva, requer validação ponta-a-ponta

**Ação imediata:**
```bash
# 1. Criar novo esquema de estoque
server/database/migrations/005-estoque-module.sql
  - CREATE TABLE armazem (id, empresa_id, nome, ...)
  - CREATE TABLE movimento_estoque (id, produto_id, armazem_id, tipo, qtd, ...) -- IMUTÁVEL
  - CREATE MATERIALIZED VIEW saldo_estoque AS SELECT produto_id, armazem_id, SUM(qtd)...

# 2. Criar view de saldo (derivado, leitura otimizada)
# 3. Implementar migração: populatear movimento_estoque do saldo atual de products
# 4. Rotas de transferência, balanço, saldo inicial
```

---

## 3. Épico 3 — Módulo Compras

**Plano requer:** Solicitação, Cotação, Ordem de Compra, Documento Entrada, Alçada

| Entidade | Status Atual | Viabilidade | Esforço | Dependências |
|----------|-------------|------------|---------|--------------|
| **Solicitação de Compra** | CRUD base existe | ✅ Pronto | **0 dias** | Nenhuma |
| **Cotação de Compra** | Schema sim, não rodado | ⚠️ Routes + lógica | **3 dias** | Solicitação |
| **Ordem de Compra** | CRUD existe | ✅ Pronto | **0 dias** | Cotação |
| **State Machine** (Solicitação → Ordem → Documento) | Não existe | 🔧 Implementar | **4 dias** | Todas acima |
| **Alçada de Compra (aprovação por valor)** | ❌ Não existe | 🔧 Motor genérico | **5 dias** | P0 infrastructure |
| **Documento de Entrada** | Schema sim, lógica não | ⚠️ Entrada + baixa estoque | **3 dias** | Ordem + Estoque (evento) |
| **Manifestação Destinatário (MDFe/NFe)** | ❌ Não existe | 🔧 Integração fiscal | **7 dias** | Documento Entrada |

**Resultado esperado:** ⚠️ **Módulo Compras 60% em 22 dias** (fiscal fica para fase 2)

**Ação imediata:**
```bash
# 1. Implementar state machine
server/modules/compras/stateMachine.js
  Solicitação (draft/aproved/rejected)
    → Cotação (draft/priced/rejected)
      → Ordem (draft/confirmed/cancelled)
        → Documento Entrada (draft/received/partially)

# 2. Criar motor de alçada
server/modules/infraestrutura/approval.js
  - checkApprovalRequired(value, userRole)
  - getApprovers(value, company_id)
  - markApproved/Rejected(entity_id, approver_id)

# 3. Evento: documento_entrada_recebido → atualiza estoque
server/modules/_events.js
  emit('documento_entrada_recebido', { doc_id, company_id })
  // Estoque escuta e cria movimento_estoque
```

---

## 4. Épico 4 — Módulo Faturamento (Mais Complexo)

**Plano requer:** Orçamento, Pedido, Documento Saída, Precificação, Validação, Comissão

| Entidade | Status Atual | Viabilidade | Esforço | Dependências |
|----------|-------------|------------|---------|--------------|
| **Orçamento** | CRUD existe | ✅ Pronto | **0 dias** | Nenhuma |
| **Pedido** | CRUD base | ✅ Pronto | **0 dias** | Orçamento |
| **Documento de Saída (NF-e)** | Schema sim, não implementado | 🔧 Saída + evento | **5 dias** | Pedido + Estoque |
| **State Machine** (Orçamento → Pedido → Saída) | Não existe | 🔧 Implementar | **3 dias** | Todas acima |
| **Condição de Pagamento** | Schema sim, não rodado | ⚠️ CRUD | **1 dia** | Nenhuma |
| **Tabela de Preços & Regra de Desconto** | ❌ Não existe | 🔧 Motor de preço | **5 dias** | Produto |
| **Precificação Agendada** | ❌ Não existe | ⚠️ Job schedule | **2 dias** | Tabela de Preços |
| **Liberação de Crédito/Estoque/Comercial** | ❌ Não existe | 🔧 Validação genérica | **4 dias** | P0 infrastructure |
| **Cálculo de Comissão** | ❌ Não existe | ⚠️ Fórmula simples | **2 dias** | Vendedor + Pedido |
| **MDFe** | ❌ Não existe | 🔧 Integração fiscal | **7 dias** | Documento Saída |

**Resultado esperado:** ⚠️ **Módulo Faturamento 60% em 29 dias** (fiscal e comissão complexa fase 2)

**Risco crítico:**
- Motor de preço é usado também em Estoque (precificação em lote)
- Implementar uma só vez, compartilhado: `server/modules/infraestrutura/pricing.js`

---

## 5. Épico 5 — Módulo Financeiro

**Plano requer:** Contas a Pagar/Receber, Caixa, Conciliação, Cheque

| Entidade | Status Atual | Viabilidade | Esforço | Dependências |
|----------|-------------|------------|---------|--------------|
| **Plano de Contas (Conta, Classe, Centro Custo)** | Schema sim, lógica não | ⚠️ CRUD | **2 dias** | Nenhuma |
| **Contas a Receber** | Schema + CRUD existem | ✅ Pronto | **0 dias** | Faturamento (evento) |
| **Contas a Pagar** | Schema + CRUD existem | ✅ Pronto | **0 dias** | Compras (evento) |
| **Caixa** | ❌ Não existe | ⚠️ CRUD + saldo | **2 dias** | Contas A/P/R |
| **Conciliação** | ❌ Não existe | 🔧 Algoritmo | **4 dias** | Caixa |
| **Cheque** | ❌ Não existe | ⚠️ CRUD | **1 dia** | Contas |
| **Relatório Caixa** | Não existe | ⚠️ Query simples | **1 dia** | Caixa |

**Resultado esperado:** ✅ **Módulo Financeiro 90% em 10 dias**

---

## 6. Épico 6 — Módulo OMS/Logística

**Plano requer:** Zona, Rota, Carga, Separação, Expedição

| Entidade | Status Atual | Viabilidade | Esforço | Dependências |
|----------|-------------|------------|---------|--------------|
| **Zona, Área, Ponto** | ❌ Não existe | ⚠️ Schema + CRUD | **3 dias** | Nenhuma (independente) |
| **Calendário, Rota** | ❌ Não existe | ⚠️ Schema + lógica | **4 dias** | Zona |
| **Veículo, Motorista** | ❌ Não existe | ⚠️ CRUD | **2 dias** | Nenhuma |
| **Agenda de Distribuição** | ❌ Não existe | 🔧 State machine | **3 dias** | Rota + Documento Saída (evento) |
| **Carga, Ordem de Separação** | ❌ Não existe | 🔧 Lógica | **4 dias** | Agenda |
| **Monitor Expedição/Distribuição** | ❌ Não existe | 🔧 Real-time + WebSocket | **5 dias** | Carga |

**Resultado esperado:** ❌ **Módulo OMS 0% — Novo, 21 dias para MVP**

---

## 🎯 Ordem de Implementação Recomendada (Caminho Crítico)

### **Fase 1 — Fundação (4 semanas)**
1. **P0 Infrastructure** (1 semana)
   - Motor de Aprovação Genérico
   - Motor de Preços Genérico
   - Event Bus (emit/subscribe)
   - Auditoria integrada (middleware)

2. **Módulo Integração** (1 semana)
   - Fornecedor (novo)
   - Grupo (genérico)
   - Consolidar schema

3. **Módulo Estoque** (2 semanas)
   - Converter saldo para event-sourcing
   - Armazém
   - Movimento imutável
   - Precificação em lote

### **Fase 2 — Operações (4 semanas)**
4. **Módulo Compras** (2 semanas)
   - State machine
   - Alçada
   - Documento entrada com evento

5. **Módulo Faturamento** (2 semanas)
   - State machine
   - Liberação (crédito/estoque/comercial)
   - Documento saída com evento
   - Comissão básica

### **Fase 3 — Financeiro + Logística (4 semanas)**
6. **Módulo Financeiro** (1 semana)
   - Contas A/P/R (consumir eventos)
   - Caixa
   - Conciliação básica

7. **Módulo OMS** (3 semanas)
   - Zona/Rota
   - Carga/Separação
   - Monitor real-time

---

## 📈 Timeline Consolidado

| Fase | Semanas | Módulos | Status |
|------|---------|---------|--------|
| 1. Fundação | 4 | P0 Infra + Integração + Estoque | 🔧 Requer refatoração |
| 2. Operações | 4 | Compras + Faturamento | ⚠️ Requer schema novo |
| 3. Financeiro + OMS | 4 | Financeiro + OMS | 🔧 Novo + integrações |
| **TOTAL** | **12 semanas** | **6 épicos completos** | |

**Velocidade realista:** 1 developer full-time, code reviews + testes = 3-4 meses para MVP produção

---

## 🚨 Top 5 Riscos & Mitigações

| Risk | Severidade | Mitigação |
|------|-----------|-----------|
| **Refator estoque (saldo → event-sourcing)** | 🔴 Crítico | Iniciar com feature flag; manter saldo antigo 2 sprints em paralelo |
| **PDV acoplado direto (require de pedidos/financeiro)** | 🔴 Crítico | Refatorar PDV para consumir eventos em vez de require |
| **Multi-tenant sem FK explícita** | 🔴 Crítico | Adicionar `company_id NOT NULL FK` em migração 004; validar todas as queries |
| **Schema fragmentado (db.js + migrations/)** | 🟠 Alto | Consolidar tudo em migrations/ versionadas; remove `applyMigrations()` |
| **Sem testes automatizados em módulos** | 🟠 Alto | Adicionar `tests/modules/` com casos de regressão por módulo |

---

## ✅ Checklist de Go/No-Go

Antes de começar cada épico, validar:

- [ ] Schema definido e migração criada
- [ ] Testes de integração multi-tenant escritos
- [ ] Eventos entre módulos documentados
- [ ] CRUD básico com validação completa
- [ ] Rate limiting aplicado se público
- [ ] Auditoria ativa (middleware)
- [ ] README do módulo com exemplos de API

---

## 💡 Próximos Passos Imediatos (Esta Semana)

1. **Revisar este plano** com time (1h)
2. **Criar issue backlog** no GitHub com épicos P1-P6
3. **Implementar P0 Infrastructure** (Motor Aprovação + Preço + Events)
   - Commit: `feat: add P0 infrastructure - approval, pricing, event bus`
4. **Refatorar PDV** para não fazer require direto
   - Commit: `refactor: decouple PDV from pedidos/financeiro modules`
5. **Consolidar migrações** (remover applyMigrations() ad-hoc)
   - Commit: `refactor: consolidate migrations into versioned T-SQL`

**Estimativa:** 1 semana de prep + fundação, pronto para Fase 1 semana 2.

