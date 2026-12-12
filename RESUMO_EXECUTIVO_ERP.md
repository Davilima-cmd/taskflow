> ⚠️ **PLANO ANTIGO — o código é a fonte da verdade.** Este documento é de 21/09/2026, anterior aos Passos 1–10 (PR #1, branch `fix/ligar-fluxo-pedido-estoque-financeiro`). Afirmações desatualizadas — ex.: "Financeiro 90% pronto" (na época não havia conciliação bancária, relatórios, nem baixa por recebimento; tudo chegou nos Passos 1, 5 e 8), "10 semanas restantes" (o trabalho dos Passos 1–10 já foi feito) e a Logística/OMS como trabalho futuro (implementada no Passo 7). Use-o como histórico, não como estado atual.
>
> ---

# 📊 Resumo Executivo — Plano de Implementação ERP

**Data:** 21/09/2026  
**Tempo total estimado:** 10 semanas restantes  
**Status atual:** P0 Infrastructure + Integração + PDV Refactor concluídos (Rodadas 1-2)

---

## 🎯 Objetivo

Expandir o TaskFlow ERP de um sistema de **kanban + chat** para uma solução **end-to-end completa** cobrindo:
- ✅ Cadastros mestres (cliente, fornecedor, produto)
- ✅ Estoque com rastreabilidade
- ✅ Compras com alçada/aprovação
- ✅ Faturamento com estado de pedido
- ✅ Financeiro (contas a pagar/receber)
- ✅ Logística (rota/carga/expedição)

---

## 📈 Viabilidade por Módulo

| Módulo | Esforço | Risco | Status Esperado | Semanas |
|--------|---------|-------|-----------------|---------|
| **P0 Infrastructure** | 🟢 Baixo | 🟢 **FEITO** | ✅ 100% pronto | 0 (concluído) |
| **Integração** | 🟢 Baixo | 🟢 **FEITO** | ✅ 100% pronto | 0 (concluído) |
| Estoque | 🟡 Médio | 🔴 **Alto** | 80% (refator saldo) | 2 |
| Compras | 🟡 Médio | 🟡 Médio | 60% (falta fiscal) | 2 |
| Faturamento | 🔴 Alto | 🔴 Alto | 60% (falta fiscal) | 3 |
| Financeiro | 🟢 Baixo | 🟢 Baixo | 90% pronto | 1 |
| OMS/Logística | 🔴 Alto | 🟡 Médio | 0% novo | 3 |

**Total:** ✅ **10 semanas restantes (2-3 meses) com 1 dev full-time + code reviews**

---

## 🔴 Top 3 Riscos Críticos

### 1️⃣ **Refatoração do Estoque (Event-Sourcing)**
- **Problema:** Saldo atualmente é coluna direta em `products.stock`
- **Solução requer:** Converter para histórico imutável de movimentos
- **Impacto:** 2 semanas de refatoração, testes intensos
- **Mitigação:** Feature flag (mantém ambos em paralelo 2 sprints)

### 2️⃣ **PDV Acoplado Diretamente** — ✅ **MITIGADO**
- **Problema:** `require('../pedidos/service')` + `require('../financeiro/service')`
- **Solução:** ✅ Convertido para event-driven (PDV escuta eventos)
- **Impacto:** 3-4 dias de refatoração — **CONCLUÍDO**
- **Mitigação:** Refatorado na Semana 1, após P0 Infrastructure

### 3️⃣ **Multi-tenant sem Foreign Key Explícita** — ✅ **MITIGADO**
- **Problema:** Tabelas dependem de filtro em queries, sem FK `company_id`
- **Solução:** ✅ FK company_id NOT NULL aplicada em migration 001/002
- **Impacto:** 1 dia de migração + validação — **CONCLUÍDO**
- **Mitigação:** Validado com testes automatizados post-migração

---

## 💡 Estratégia de Implementação

### **Fase 1 — Fundação (Semana 1) — ✅ CONCLUÍDA**
Criar camada de infraestrutura compartilhada que todos os módulos reutilizam:
- **Motor de Aprovação** (config-driven) ✅
- **Motor de Preços** (rules-based) ✅
- **Event Bus** (pub/sub) ✅
- **Migrações consolidadas** (remover `ALTER TABLE` ad-hoc) ✅
- **PDV Refactor** (desacoplar via Event Bus) ✅

**Bloqueador:** ~~Sem isso, cada módulo reescreve mesma lógica.~~ **RESOLVIDO**

### **Fase 2 — Integração (Semana 2) — ✅ CONCLUÍDA**
- Fornecedor (novo) ✅
- Grupo (genérico polimórfico) ✅
- Schema consolidado (migrations 001/002) ✅

### **Fase 3 — Operações (Semanas 3-6) — PRÓXIMO**
Implementar módulos principais em cadeia:
1. **Estoque** (com event-sourcing) — Semana 3-4
2. **Compras** (state machine + alçada) — Semana 4-5
3. **Faturamento** (state machine + validação) — Semana 5-6

### **Fase 4 — Fechamento (Semanas 7-10)**
- Financeiro (contas a pagar/receber consumindo eventos) — Semana 7
- OMS/Logística (roteirização, carga, monitor) — Semana 8-10
- Documentação + testes E2E

---

## 📋 Arquitetura Proposta

```
┌─────────────────────────────────────────────────┐
│  Frontend (React 18 + Vite)                     │
└─────────────────────────────────────────────────┘
              ↓ HTTP + WebSocket
┌─────────────────────────────────────────────────┐
│  Backend (Express)                              │
├─────────────────────────────────────────────────┤
│  P0 Infrastructure (Shared)                     │
│  ├─ Motor Aprovação (config-driven)             │
│  ├─ Motor Preços (rules-based)                  │
│  ├─ Event Bus (pub/sub)                         │
│  └─ Auditoria (middleware)                      │
├─────────────────────────────────────────────────┤
│  Módulos (Independent)                          │
│  ├─ Integração (Clientes/Fornecedores)          │
│  ├─ Estoque (Movimento imutável)                │
│  ├─ Compras (State Machine → Estoque)           │
│  ├─ Faturamento (State Machine → Financeiro)    │
│  ├─ Financeiro (Eventos)                        │
│  └─ OMS (Eventos)                               │
├─────────────────────────────────────────────────┤
│  Integração Fiscal (Fase 2)                     │
│  ├─ NF-e / MDFe                                 │
│  └─ Sefaz                                       │
└─────────────────────────────────────────────────┘
              ↓ SQL
┌─────────────────────────────────────────────────┐
│  Azure SQL Server                               │
│  ├─ Schema Integração                           │
│  ├─ Schema Estoque (events log)                 │
│  ├─ Schema Compras/Faturamento/Financeiro       │
│  └─ Schema OMS/Logística                        │
└─────────────────────────────────────────────────┘
```

---

## ✅ Critérios de Sucesso

1. ✅ **P0 Infrastructure 100%** — Go/No-Go para Integração + Estoque
2. ✅ **Módulo Integração 100%** — Go/No-Go para Estoque
3. ⏳ **Estoque com event-sourcing validado** — Go/No-Go para Compras
4. ⏳ **Compras + Faturamento com estado machine** — Go/No-Go para Financeiro
5. ⏳ **Financeiro consumindo eventos** — Go/No-Go para OMS
6. ⏳ **OMS com 1 rota de teste** — MVP produção

**Velocidade esperada:**
- Semana 1: P0 + PDV Refactor ✅
- Semana 2: Integração ✅
- Semana 3-4: Estoque ⏳
- Semana 4-5: Compras ⏳
- Semana 5-6: Faturamento ⏳
- Semana 7: Financeiro ⏳
- Semana 8-10: OMS (risco) ⏳
- Semana 10-12: Testes, fiscal, otimização ⏳

---

## 💰 ROI (Return on Investment)

| Benefício | Impacto | Timeline |
|-----------|---------|----------|
| Reduzir entrada manual de pedidos | -60% tempo | Semana 6 |
| Visibilidade de estoque real-time | -40% stockout | Semana 4 |
| Automação de aprovações | -50% delays | ✅ Semana 1 |
| Controle financeiro | -30% perdas | Semana 7 |
| Rastreamento de logística | +40% satisfação | Semana 10 |

**Investimento:** 1 dev + infra = ~$15-20k  
**Retorno (anual):** ~$100-150k (economia + receita)  
**Payback:** 2-3 meses

---

## 🚨 Go/No-Go — Semana 3 (Início Estoque)

**Critérios:**
- [x] Motor de Aprovação implementado + testado
- [x] Motor de Preços implementado + testado
- [x] Event Bus funcional com 1 exemplo
- [x] Migrações consolidadas (FK company_id)
- [x] Testes passando (0 regressões)
- [x] Code review aprovado
- [x] PDV desacoplado via eventos
- [x] Módulo Integração (Fornecedor + Grupo) pronto

**Se tudo passar:** ✅ **AUTORIZADO** — Iniciar Semana 3 (Estoque)

---

## 📞 Próximas Ações (Próxima Semana)

1. **Kickoff Semana 3** segunda-feira 9h — Iniciar Módulo Estoque
2. **Daily standup** 10h (15 min)
3. **Code review Friday** 16h (30 min)
4. **Definir schema de estoque** (event-sourcing, armazém, movimentos)

**Documentação completa:**
- 📄 [PLANO_IMPLEMENTACAO_ERP.md](/C:/taskflow/PLANO_IMPLEMENTACAO_ERP.md) — Roadmap 10 semanas restantes
- 📄 [SEMANA_1_P0_INFRASTRUCTURE.md](/C:/taskflow/SEMANA_1_P0_INFRASTRUCTURE.md) — Detalhes semana 1 (concluída)
- 📄 [SEMANA_2_INTEGRACAO.md](/C:/taskflow/SEMANA_2_INTEGRACAO.md) — Semana 2 concluída
- 📄 [API_CONTRACT.md](/C:/taskflow/API_CONTRACT.md) — Contrato de endpoints atualizado
- 📄 [server/ARCHITECTURE.md](/C:/taskflow/server/ARCHITECTURE.md) — Arquitetura consolidada

---

**Status: 🟢 READY FOR STOCK MODULE (Semana 3)**

*Quaisquer dúvidas, chamar reunião de 30 min com team.*

