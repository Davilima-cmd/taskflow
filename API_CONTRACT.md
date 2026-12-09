> ⚠️ **DOCUMENTO DESATUALIZADO — o código é a fonte da verdade.** Este contrato não cobre os endpoints criados nos Passos 1–10 (PR #1, branch `fix/ligar-fluxo-pedido-estoque-financeiro`): estoque (produtos, saldos, movimentos, balanços, reprocessamento), financeiro (lançamentos, baixa, conciliação OFX, relatórios), documentos de saída, orçamentos, indústria (fichas, ordens, apontamentos, planejamento), OMS (zonas, rotas, separação, agenda, cozinha, motorista), permissões por usuário e autoatendimento/IA. A base URL `http://localhost:3000/api` também diverge do padrão real do servidor (porta 3001, `server/index.js`). Use-o como referência histórica dos endpoints antigos, não como o contrato atual.
>
> ---

# Contrato de API — TaskFlow ERP

## Visão Geral

- **Base URL:** `http://localhost:3000/api` (desenvolvimento) | Azure App Service (produção)
- **Autenticação:** JWT Bearer token no header `Authorization: Bearer <token>`
- **Multi-tenant:** Isolamento por `company_id` extraído do JWT
- **Rate Limiting:**
  - Login: 5 requisições por minuto por IP
  - Registro: 3 requisições por hora por IP
  - Autoatendimento (público): 20 requisições por minuto por IP

---

## Autenticação

### POST /api/auth/register
Registro de novo usuário (público, rate-limited)

**Request:**
```json
{
  "email": "user@example.com",
  "password": "securepassword",
  "name": "Full Name"
}
```

**Response (201):**
```json
{
  "token": "eyJhbGc...",
  "user": {
    "id": 1,
    "email": "user@example.com",
    "name": "Full Name",
    "company_id": 1,
    "role": "VENDEDOR"
  }
}
```

**Notas:**
- Novo usuário recebe `company_id` automaticamente no backend (não via request body)
- Padrão: role = "VENDEDOR", is_admin = false
- Controle de privilégios: só usuário ADMIN pode conceder admin/gerente

### POST /api/auth/login
Login de usuário existente (público, rate-limited)

**Request:**
```json
{
  "email": "user@example.com",
  "password": "securepassword"
}
```

**Response (200):**
```json
{
  "token": "eyJhbGc...",
  "user": {
    "id": 1,
    "email": "user@example.com",
    "name": "Full Name",
    "company_id": 1,
    "role": "VENDEDOR",
    "is_admin": false
  }
}
```

---

## Kanban / Tarefas

### GET /api/board/summary
Sumário do kanban do usuário (autenticado)

**Response (200):**
```json
{
  "summary": {
    "total": 15,
    "pending": 5,
    "in_progress": 7,
    "completed": 3
  },
  "tasks": [
    {
      "id": 1,
      "title": "Task 1",
      "description": "Descrição",
      "status": "pending",
      "company_id": 1,
      "priority": "normal",
      "deleted_at": null
    }
  ]
}
```

### GET /api/board/:id
Obter tarefa específica (autenticado)

**Response (200):**
```json
{
  "id": 1,
  "title": "Task 1",
  "description": "Descrição",
  "status": "pending",
  "company_id": 1,
  "priority": "normal",
  "created_at": "2024-01-01T10:00:00Z"
}
```

### POST /api/board
Criar nova tarefa (autenticado)

**Request:**
```json
{
  "title": "New Task",
  "description": "Task description",
  "status": "pending",
  "priority": "high"
}
```

**Response (201):**
```json
{
  "id": 2,
  "title": "New Task",
  "company_id": 1,
  "status": "pending",
  "priority": "high"
}
```

### PUT /api/board/:id
Atualizar tarefa (autenticado)

**Request:**
```json
{
  "title": "Updated Title",
  "status": "in_progress",
  "priority": "normal"
}
```

**Response (200):** Tarefa atualizada

### DELETE /api/board/:id
Soft-delete de tarefa (autenticado)

**Response (204):** Sem conteúdo

---

## Usuários (Restrito a ADMIN)

### GET /api/usuarios
Listar usuários da empresa (ADMIN apenas)

**Response (200):**
```json
{
  "users": [
    {
      "id": 1,
      "name": "Admin User",
      "email": "admin@example.com",
      "role": "ADMIN",
      "is_admin": true,
      "company_id": 1
    }
  ]
}
```

### POST /api/usuarios
Criar novo usuário (ADMIN apenas)

**Request:**
```json
{
  "name": "New User",
  "email": "newuser@example.com",
  "password": "temppassword",
  "role": "VENDEDOR"
}
```

**Response (201):** Usuário criado

**Notas:**
- Campo `is_admin` e `role` **não podem** vir do request body
- Apenas ADMIN pode atribuir roles ou promover a admin
- Senha é obrigatória no primeiro cadastro (gerada ou fornecida pelo admin)

### PUT /api/usuarios/:id
Atualizar usuário (ADMIN apenas, self-update limitado)

**Request:**
```json
{
  "name": "Updated Name",
  "phone": "+55 11 99999-9999"
}
```

**Response (200):** Usuário atualizado

**Notas:**
- Whitelist de campos permitidos: `name`, `phone`, `avatar_url`, `color`
- Campos sensíveis (`password_hash`, `role`, `is_admin`) requerem rota separada

### DELETE /api/usuarios/:id
Soft-delete de usuário (ADMIN apenas)

**Response (204):** Sem conteúdo

---

## Chat (Realtime via WebSocket)

### WebSocket Connection
`ws://localhost:3000` (com upgrade de HTTP)

**Autenticação:**
```javascript
socket.handshake.auth = {
  token: "eyJhbGc..."
};
```

**Validação:**
- Token JWT obrigatório no `handshake.auth.token`
- Sem token ou token inválido: conexão rejeitada
- Company_id extraído do token para isolamento multi-tenant

### Eventos

#### chat:send
Enviar mensagem (autenticado)

**Payload:**
```json
{
  "channel": "geral",
  "text": "Hello team!",
  "company_id": 1
}
```

**Resposta:**
- Broadcast para `company:1:chat:geral` apenas
- Persistência em tabela `messages`

#### chat:delete
Deletar mensagem (autenticado, validação de propriedade)

**Payload:**
```json
{
  "message_id": 42,
  "channel": "geral",
  "company_id": 1
}
```

**Resposta:**
- Soft-delete (update `deleted_at`)
- Broadcast do event delete para room específico

#### chat:history
Obter histórico de canal (autenticado)

**Payload:**
```json
{
  "channel": "geral",
  "limit": 50,
  "offset": 0
}
```

**Resposta:**
```json
{
  "messages": [
    {
      "id": 1,
      "text": "Message text",
      "user_id": 1,
      "user_name": "User Name",
      "created_at": "2024-01-01T10:00:00Z"
    }
  ]
}
```

---

## Autoatendimento (Público)

### POST /api/autoatendimento/order
Submeter pedido de autoatendimento (público, rate-limited 20/min)

**Request:**
```json
{
  "company_id": 1,
  "items": [
    {
      "product_id": 5,
      "quantity": 2
    },
    {
      "product_id": 10,
      "quantity": 1
    }
  ],
  "customer": {
    "name": "Customer Name",
    "phone": "+55 11 99999-9999",
    "address": "Rua X, 123"
  }
}
```

**Response (201):**
```json
{
  "order_id": 123,
  "status": "pending",
  "total": 150.50,
  "customer": "Customer Name",
  "created_at": "2024-01-01T10:00:00Z"
}
```

**Validações:**
- Preço é consultado no servidor (não de request body)
- Product_id e quantity obrigatórios
- Total calculado no servidor

### GET /api/autoatendimento/order/:order_id/receipt
Obter recibo do pedido (público)

**Response (200):**
```json
{
  "order_id": 123,
  "status": "paid",
  "items": [...],
  "total": 150.50,
  "receipt_number": "RCP-2024-123"
}
```

### POST /api/autoatendimento/order/:order_id/receipt
Finalizar pedido com comprovante (público, com upload)

**Request (multipart/form-data):**
- `proof_image`: arquivo (JPEG, PNG, WebP; máx 8MB)
- `notes`: texto opcional

**Response (200):**
```json
{
  "order_id": 123,
  "status": "completed",
  "receipt_url": "/uploads/rcpt-uuid.jpg"
}
```

**Validações de upload:**
- MIME types: image/jpeg, image/png, image/webp
- Magic byte validation (assinatura binária)
- Arquivo armazenado com nome criptográfico (não original)
- Extensão original descartada

---

## Erros Padrão

### 401 Unauthorized
```json
{
  "error": "Token inválido ou expirado"
}
```

### 403 Forbidden
```json
{
  "error": "Você não tem permissão para acessar este recurso"
}
```

### 429 Too Many Requests (Rate Limited)
```json
{
  "error": "Muitas requisições. Aguarde antes de tentar novamente."
}
```

### 500 Internal Server Error
```json
{
  "error": "Erro interno do servidor",
  "id": "error-uuid-for-logging"
}
```

---

## Boas Práticas

1. **Multi-tenant Isolamento:**
   - Todas as queries filtram por `company_id` + `deleted_at IS NULL`
   - WebSocket rooms isoladas por tenant: `company:{id}:chat:{channel}`

2. **Campos Sensíveis:**
   - Nunca logar `password`, `password_hash`, `token`, `jwt`, `authorization`
   - Redação automática em middleware logger

3. **Validação:**
   - Campos `role` e `is_admin` nunca vêm do cliente
   - Preços sempre consultados no servidor
   - Propriedade de recursos verificada antes de permitir ação

4. **Upload:**
   - MIME + magic byte validation
   - Nomes criptográficos no servidor
   - Limite de 8MB por arquivo

---

## Integração (Fornecedores + Grupos)

### POST /api/integracao/fornecedor
Criar novo fornecedor (autenticado)

**Request:**
```json
{
  "nome": "Fornecedor Exemplo",
  "cnpj": "12.345.678/0001-90",
  "contato_principal": "João Silva",
  "categoria": "MATÉRIA-PRIMA"
}
```

**Response (201):**
```json
{
  "id": 1,
  "nome": "Fornecedor Exemplo",
  "cnpj": "12.345.678/0001-90",
  "contato_principal": "João Silva",
  "categoria": "MATÉRIA-PRIMA",
  "grupo_id": 1,
  "company_id": 1,
  "created_at": "2024-01-01T10:00:00Z"
}
```

**Notas:**
- Integração com Approval Service: categoria "CRÍTICO" requer aprovação GERENTE+
- Integração com Pricing Engine: desconto por categoria aplicado automaticamente
- Evento emitido: `fornecedor_criado`

---

### GET /api/integracao/fornecedor/:id
Obter fornecedor específico (autenticado)

**Response (200):**
```json
{
  "id": 1,
  "nome": "Fornecedor Exemplo",
  "cnpj": "12.345.678/0001-90",
  "contato_principal": "João Silva",
  "categoria": "MATÉRIA-PRIMA",
  "grupo_id": 1,
  "company_id": 1,
  "created_at": "2024-01-01T10:00:00Z",
  "updated_at": "2024-01-01T10:00:00Z"
}
```

---

### GET /api/integracao/fornecedor
Listar fornecedores (autenticado, paginado)

**Query Params:**
- `search` (opcional): busca por nome ou CNPJ
- `limit` (padrão 50, máx 100)
- `offset` (padrão 0)

**Response (200):**
```json
{
  "fornecedores": [
    {
      "id": 1,
      "nome": "Fornecedor Exemplo",
      "cnpj": "12.345.678/0001-90",
      "contato_principal": "João Silva",
      "categoria": "MATÉRIA-PRIMA",
      "grupo_id": 1,
      "created_at": "2024-01-01T10:00:00Z"
    }
  ],
  "total": 1,
  "limit": 50,
  "offset": 0
}
```

---

### PATCH /api/integracao/fornecedor/:id
Atualizar fornecedor (autenticado)

**Request:**
```json
{
  "nome": "Novo Nome",
  "contato_principal": "Maria Santos",
  "categoria": "EMBALAGEM"
}
```

**Response (200):** Fornecedor atualizado
**Evento emitido:** `fornecedor_atualizado`

---

### DELETE /api/integracao/fornecedor/:id
Inativar fornecedor (soft delete, autenticado)

**Response (204):** Sem conteúdo
**Evento emitido:** `fornecedor_inativado`

---

## Status de Implementação

✅ Autenticação (com privilégios)
✅ Kanban/Tarefas
✅ Usuários (ADMIN)
✅ Chat realtime (WebSocket)
✅ Autoatendimento (público)
✅ Integração - Fornecedores (CRUD completo + eventos)
✅ Integração - Grupos (polimórfico base)
✅ P0 Infrastructure (Approval, Pricing, Event Bus, Migrations)
✅ PDV Refactor (event-driven)
⏳ Pedidos (pedidos módulo em construção)
⏳ Financeiro (relatórios)
⏳ Estoque/Compras
⏳ Catálogo/Produtos

