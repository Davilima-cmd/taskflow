> ⚠️ **PLANO ANTIGO — o código é a fonte da verdade.** Este documento é de 2026-09-21, anterior aos Passos 1–10 (PR #1, branch `fix/ligar-fluxo-pedido-estoque-financeiro`), e contém afirmações que o código atual desmente — ex.: "Orçamento — CRUD existe — Pronto" (o orçamento não existia; foi criado no Passo 2), "Documento de Saída — Schema sim, não implementado" (nem o schema existia; o doc. saída foi criado no Passo 2), "Módulo Financeiro 90% em 10 dias" (não havia conciliação nem relatórios; chegaram no Passo 5), OMS "0% — Novo" (implementado no Passo 7) e a Indústria nem aparece no plano (criada no Passo 3). Use-o como histórico, não como estado atual.
>
> ---

# 🚀 Plano de Implementação ERP — Análise de Viabilidade

**Data:** 2026-09-21  
**Stack:** Node.js + Express + Azure SQL + React 18  
**Status Atual:** P0 Infrastructure + Integração + PDV Refactor concluídos (Rodadas 1-2)  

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
| **Fornecedor** | ✅ **IMPLEMENTADO** (Semana 2) | ✅ Pronto | **0 dias** | Nenhuma |
| **Colaborador / Vendedor** | Existe `vendedores/` | ✅ CRUD pronto | **1 dia** | Nenhuma |
| **Grupo (Cliente/Fornecedor/Vendedor)** | ✅ **IMPLEMENTADO** (polimórfico) | ✅ Pronto | **0 dias** | Modelo polimórfico |
| **Contato** | Schema sim, CRUD não | ⚠️ Criar routes/service | **2 dias** | Nenhuma |
| **Mensagens Padrão** | Não existe | ⚠️ Schema + CRUD | **1 dia** | Nenhuma |

**Resultado esperado:** ✅ **Módulo Integração 100% — FORNECEDOR E GRUPO CONCLUÍDOS**

**Ação imediata:**
```bash
# 1. Consolidar schema de Integração (já feito na migration 001/002)
# server/database/migrations/001_baseline_schema.sql
#   - CREATE TABLE grupos (...)
#   - CREATE TABLE grupo_fornecedor (...)
#   - CREATE TABLE contatos (...)
#   - CREATE TABLE mensagens_padrao (...)

# 2. Implementar módulo genérico Grupo (FEITO)
# server/modules/integracao/grupo/entity.js    # Polimórfico
# server/modules/integracao/grupo/repository.js

# 3. Criar rotas de fornecedor/contato (FORNECEDOR FEITO)
# server/modules/integracao/fornecedor/routes.js
# server/modules/integracao/contato/routes.js  # PENDENTE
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

### **Fase 1 — Fundação (4 semanas) — CONCLUÍDA**

1. **P0 Infrastructure** (1 semana) ✅ **CONCLUÍDA**
   - Motor de Aprovação Genérico
   - Motor de Preços Genérico
   - Event Bus (emit/subscribe)
   - Auditoria integrada (middleware)
   - Migrações consolidadas (FK company_id)

2. **PDV Refactor** (dentro da Semana 1) ✅ **CONCLUÍDA**
   - Desacoplamento do Financeiro via Event Bus

3. **Módulo Integração** (1 semana) ✅ **CONCLUÍDA**
   - Fornecedor (novo)
   - Grupo (genérico polimórfico)
   - Consolidar schema (migrations 001/002)

4. **Módulo Estoque** (2 semanas) ⏳ **PRÓXIMO**
   - Converter saldo para event-sourcing
   - Armazém
   - Movimento imutável
   - Precificação em lote

### **Fase 2 — Operações (4 semanas)**

5. **Módulo Compras** (2 semanas)
   - State machine
   - Alçada
   - Documento entrada com evento

6. **Módulo Faturamento** (2 semanas)
   - State machine
   - Liberação (crédito/estoque/comercial)
   - Documento saída com evento
   - Comissão básica

### **Fase 3 — Financeiro + Logística (4 semanas)**

7. **Módulo Financeiro** (1 semana)
   - Contas A/P/R (consumir eventos)
   - Caixa
   - Conciliação básica

8. **Módulo OMS** (3 semanas)
   - Zona/Rota
   - Carga/Separação
   - Monitor real-time

---

## 📈 Timeline Consolidado

| Fase | Semanas | Módulos | Status |
|------|---------|---------|--------|
| 1. Fundação | 2 | P0 Infra + PDV Refactor + Integração | ✅ **CONCLUÍDA** |
| 2. Operações | 4 | Compras + Faturamento | ⏳ Pendente |
| 3. Financeiro + OMS | 4 | Financeiro + OMS | ⏳ Pendente |
| **TOTAL** | **10 semanas restantes** | **4 épicos restantes** | |

**Velocidade realista:** 1 developer full-time, code reviews + testes = 2-3 meses para MVP produção

---

## 🚨 Top 5 Riscos & Mitigações

| Risk | Severidade | Mitigação |
|------|-----------|-----------|
| **Refator estoque (saldo → event-sourcing)** | 🔴 Crítico | Iniciar com feature flag; manter saldo antigo 2 sprints em paralelo |
| **Multi-tenant sem FK explícita** | 🟢 **MITIGADO** | FK company_id NOT NULL aplicada em migration 001/002 |
| **Schema fragmentado (db.js + migrations/)** | 🟢 **MITIGADO** | Consolidado em migrations/ versionadas; `applyMigrations()` removido |
| **Sem testes automatizados em módulos** | 🟠 Alto | Adicionar `tests/modules/` com casos de regressão por módulo |
| **PDV acoplado direto (require de pedidos/financeiro)** | 🟢 **MITIGADO** | PDV refatorado para event-driven (Semana 1) |

---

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

## 💡 Próximos Passos Imediatos (Próxima Semana)

1. **Iniciar Módulo Estoque** (event-sourcing)
   - Commit: `feat: add Estoque module - event sourcing, warehouse, movements`
2. **Criar issue backlog** no GitHub com épicos P1-P4 restantes
3. **Validar schema de estoque** com time (1h)

**Estimativa:** Semana 2 (Estoque) pronta para começar.

