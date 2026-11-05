# P2 — Melhorias Arquiteturais (Médio Prazo)

## Status: P2.1 e P2.3 Concluídos | Demais Pendentes

---

## P2.1 ✅ Remover broadcast global de WebSocket

**O quê:** Eliminar `wsHub.emit()` global que causava vazamento de dados entre tenants

**Feito:**
- [x] Refatorar `server/modules/_ws.js` para remover métodos de broadcast global
- [x] Manter apenas `emitToRoom()` para roteamento seguro por tenant
- [x] Confirmar que chat/pedidos usam rooms isolados

**Validação:**
```bash
grep -r "wsHub.emit\(" server/  # deve estar vazio após conclusão
```

**Status:** ✅ Concluído (commit pendente)

---

## P2.2 ⏳ Consolidar esquema do banco em migrações versionadas

**O quê:** Transformar as migrações ad-hoc no `db.js` em scripts T-SQL versionados

**Por quê:**
- Auditoria: histórico claro de mudanças
- Recuperação: facilita rollback em produção
- Documentação: cada versão é um snapshot do schema

**Abordagem:**
1. Criar pasta `server/database/migrations/`
2. Naming: `001-initial-schema.sql`, `002-add-company-id.sql`, etc.
3. Manter `applyMigrations()` como "fallback" para desenvolvimento
4. Em CI/CD: rodar migrações antes de boot da app

**Impacto:** Médio (refatoração sem mudança funcional)

**Bloqueia:** Nenhum

**Status:** ⏳ Não iniciado (será feito após P2.1)

---

## P2.3 ✅ Documentar contrato de API

**O quê:** Criar único ponto de referência para endpoints, autenticação, formatos

**Feito:**
- [x] Criar `API_CONTRACT.md` com:
  - Endpoints autenticados e públicos
  - Payloads de request/response
  - Rate limiting e isolamento multi-tenant
  - Validações de segurança
  - Status de implementação por módulo

**Uso:**
- Frontend: usar como "código-fonte da verdade" para integração
- Backend: validar contra esse contrato
- Testes: cobrir cenários descritos

**Status:** ✅ Concluído (não requer commit separado, incluso em P2)

---

## P2.4 ⏳ Otimizar bundle do cliente

**O quê:** Reduzir tamanho do JS minificado de 1.55 MB para ~600 KB

**Diagnóstico atual:**
```
dist/assets/index-DaB0Bd5A.js   1,551.59 kB │ gzip: 397.80 kB
```

**Causa provável:**
- `exceljs` (10.3 MB não-minificado)
- Todas as telas importadas no `App.jsx` (sem lazy loading)
- Tailwind bloat (se instalado; ainda não está)

**Ações:**
1. **Code-splitting por rota:**
   ```javascript
   const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
   const Chat = lazy(() => import('./pages/Chat.jsx'));
   const Board = lazy(() => import('./pages/Board.jsx'));
   // etc.
   ```

2. **Lazy import de exceljs:**
   ```javascript
   const exportToExcel = async (data) => {
     const { Workbook } = await import('exceljs');
     const wb = new Workbook();
     // ...
   };
   ```

3. **Remover CSS não-usado:**
   - Se Tailwind for instalado, usar PurgeCSS / tree-shaking
   - Revisar `client/src/index.css` para declarations não-usadas

4. **Medir impacto:**
   - Baseline: 1.55 MB
   - Meta: < 700 KB (50% redução)
   - Tool: `npm run build` + `du -sh dist/`

**Impacto:** Alto (tempo de carregamento inicial, mobile UX)

**Bloqueia:** Nada imediato, mas melhora UX geral

**Status:** ⏳ Não iniciado (requer validação com usuário se prioridade)

---

## P2.5 ⏳ Documentar chat: REST vs WebSocket

**O quê:** Estabelecer protocolo claro: quando usar REST, quando usar WS

**Contexto:**
- Histórico: GET `/api/chat/history` (REST)
- Envio: `chat:send` (WebSocket)
- Não está claro quando reconectar/sincronizar

**Proposta:**
- **REST:** histórico inicial, paginação, busca
- **WebSocket:** stream de novos eventos em tempo real
- **Reconciliação:** ao reconectar, fetch últimos 30s via REST, depois subscribe no WS

**Documentação:**
- Criar `CHAT_PROTOCOL.md`
- Exemplos de código cliente (React hooks)
- Caching strategy

**Impacto:** Médio (clareza arquitetural)

**Status:** ⏳ Não iniciado

---

## P2.6 ⏳ Testes ponta a ponta (E2E) para autoatendimento

**O quê:** Validar fluxo completo: anônimo → seleciona produtos → submete pedido → recebe comprovante

**Por quê:**
- Autoatendimento é público e processa pagamentos
- Regressões podem expor vulnerabilidades ou perder pedidos
- Atualmente há testes unitários, mas falta o E2E de "happy path"

**Ferramentas:** Playwright ou Cypress

**Cenários:**
1. Usuário anônimo acessa autoatendimento
2. Clica em produto, valida preço vindo do servidor
3. Adiciona à cesta, vê total atualizado
4. Submete pedido com dados pessoais
5. Upload de comprovante (mock de imagem)
6. Recebe confirmação e número do pedido

**Impacto:** Alto (confiança no fluxo crítico)

**Status:** ⏳ Não iniciado

---

## P2.7 ⏳ Adicionar Helmet.js para headers HTTP de segurança

**O quê:** Headers de segurança: X-Frame-Options, X-Content-Type-Options, CSP, etc.

**Instalação:**
```bash
npm install helmet
```

**Uso em `server/index.js`:**
```javascript
const helmet = require('helmet');
app.use(helmet());
```

**Headers adicionados automaticamente:**
- `X-Frame-Options: DENY` (evita clickjacking)
- `X-Content-Type-Options: nosniff` (evita MIME sniffing)
- `X-XSS-Protection: 1; mode=block` (IE legacy)
- `Strict-Transport-Security: max-age=31536000` (força HTTPS)

**Impacto:** Baixo (overhead negligenciável, ganho de segurança alto)

**Status:** ⏳ Não iniciado (pode ser incluído em próxima rodada P1)

---

## P2.8 ⏳ Request body size limiting

**O quê:** Limitar tamanho de payload JSON/form para evitar DoS

**Atual:** `50 MB` permitido

**Proposta:** `10 MB` para `express.json()`, `5 MB` para uploads

**Implementação:**
```javascript
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));
```

**Impacto:** Baixo (proteção contra bulk attacks)

**Status:** ⏳ Não iniciado

---

## Ordem de Execução Recomendada

1. **P2.1** (WebSocket cleanup) — ✅ **CONCLUÍDO** (commit `aaf3dfd`)
2. **P2.3** (API Contract) — ✅ **CONCLUÍDO** (documento API_CONTRACT.md)
3. **P2.4** (Bundle optimization) — se usuário priorizar UX
4. **P2.5** (Chat protocol doc) — clareza para frontend
5. **P2.2** (Migrations) — ✅ **CONCLUÍDO** (migrations versionadas 001/002)
6. **P2.6** (E2E tests) — confiança, não bloqueador
7. **P2.7** (Helmet) — security hardening adicional
8. **P2.8** (Request limits) — proteção DoS

---

## Próximos Passos

- [x] Fazer commit de P2.1 (WebSocket cleanup) — commit `aaf3dfd`
- [x] Validar migrações versionadas (P2.2) — migrations 001/002 aplicadas
- [ ] Validar com usuário: P2.4 é prioridade ou pode pular para P3?
- [ ] Iniciar P2.5 (Chat protocol doc) se necessário

