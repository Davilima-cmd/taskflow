# Red'elicias ERP (TaskFlow)

ERP administrativo multi-tenant de operação: autenticação e RBAC, catálogo, pedidos
(kanban), PDV, financeiro, vendedores, usuários, estoque, compras, faturamento,
dashboard com KPIs e chat interno em tempo real.

> **Escopo:** ERP **administrativo**, sem regras fiscais. Não é um sistema fiscal e
> nenhuma regra fiscal deve ser inventada aqui.

---

## 1. Stack real

| Camada   | Tecnologia                                               |
| -------- | -------------------------------------------------------- |
| Backend  | Node.js + Express (CommonJS)                             |
| Banco    | Azure SQL / SQL Server (T-SQL) via `mssql`               |
| Realtime | Socket.IO (chat e kanban), com token JWT obrigatório     |
| Frontend | React 18 + Vite 5, React Router, Axios, Socket.IO client |
| Planilhas| ExcelJS (no client)                                      |
| Testes   | `node:test` (fundação dos módulos)                       |

O frontend **não usa Tailwind**. Todas as telas usam o design system próprio em
`client/src/index.css` (ver seção 5).

---

## 2. Estrutura

```
taskflow/
├── client/                     # React + Vite
│   ├── index.html
│   └── src/
│       ├── App.jsx             # rotas
│       ├── index.css           # design system "Kinetic Enterprise"
│       ├── components/         # Layout, Sidebar, Header, modais
│       ├── context/            # AuthContext, ThemeContext
│       ├── pages/              # telas do ERP
│       └── services/api.js     # instância Axios (JWT + tratamento de 401)
├── server/                     # Express + Azure SQL
│   ├── index.js                # bootstrap, rotas e Socket.IO
│   ├── db.js                   # adaptador T-SQL
│   ├── middleware/             # requireAuth, logger
│   ├── routes/auth.js
│   └── modules/<modulo>/       # routes → controller → service → repository → validator
├── tests/                      # testes de fundação (node:test)
├── backups/                    # backups locais de refatoração (não versionado)
└── frontend_html_reference/    # referência visual aprovada (HTMLs)
```

Arquitetura de módulo obrigatória: **routes → controller → service → repository → validator**.
Rotas fixas devem ser declaradas **antes** das rotas dinâmicas `/:id`.

---

## 3. Como rodar

### Backend (porta padrão 3001)

```bash
cd server
npm install
npm run dev        # ou: npm start
```

### Frontend (porta padrão 5173)

```bash
cd client
npm install
npm run dev
```

Acesse `http://localhost:5173`. O `vite.config.js` faz proxy de `/api` e
`/socket.io` para `http://localhost:3001`.

### Variáveis de ambiente

O backend lê `server/.env` (nunca versionado).

| Variável        | Uso                                                        |
| --------------- | ---------------------------------------------------------- |
| `DB_HOST`       | host do Azure SQL / SQL Server                             |
| `DB_PORT`       | porta (1433 por padrão)                                    |
| `DB_USER`       | usuário do banco                                           |
| `DB_PASSWORD`   | senha do banco                                             |
| `DB_NAME`       | nome do banco                                              |
| `DB_ENCRYPT`    | criptografia da conexão                                    |
| `DB_TRUST_CERT` | confiança no certificado do servidor                       |
| `JWT_SECRET`    | **obrigatório**, sem valor padrão (o boot falha se ausente) |
| `PORT`          | porta da API (padrão 3001)                                 |
| `CORS_ORIGINS`  | origens permitidas, separadas por vírgula                  |

No frontend, `VITE_API_URL` é opcional (o padrão é o proxy `/api`).

---

## 4. Testes e build

```bash
# testes de fundação dos módulos (na raiz)
npm test

# build de produção do frontend
cd client && npm run build
```

Estado validado desta base: **23 testes passando / 0 falhas** e build do frontend
concluído com sucesso. O aviso de chunk grande do `exceljs` é esperado e não falha
o build.

---

## 5. Design system — "Kinetic Enterprise"

A interface segue a referência aprovada em `frontend_html_reference/HTML DO FRONT`:

- **Tipografia:** Plus Jakarta Sans.
- **Ícones:** Material Symbols Outlined (classe utilitária `.ms`).
- **Primária:** âmbar `#F57C00` (hover `#E65100`); KPI âncora em obsidiana.
- **Sucesso:** esmeralda `#1B6D24`; **erro:** `#BA1A1A`.
- **Formas:** cartões `12px`, controles/pills totalmente arredondados.
- **Tema claro é o padrão**; a variante escura do `Image 15.markdown` é ativada
  pelo botão de tema no header e aplicada via `[data-theme="dark"]`.

Todos os tokens são variáveis CSS (`--k-*`) definidas em `client/src/index.css`,
com aliases de compatibilidade (`--ink`, `--line`, `--card`, `--accent`) para as
telas legadas.

---

## 6. Módulos e rotas da API

| Prefixo                                | Módulo                                     |
| -------------------------------------- | ------------------------------------------ |
| `/api/auth`                            | login, registro, sessão (`me`)             |
| `/api/dashboard`                       | KPIs, vendas recentes                      |
| `/api/pedidos`                         | pedidos / kanban                           |
| `/api/catalogo`                        | catálogo, categorias, upload               |
| `/api/pdv`                             | ponto de venda                             |
| `/api/financeiro`                      | contas a receber/pagar, resumo             |
| `/api/vendedores`                      | vendedores                                 |
| `/api/usuarios`                        | usuários e permissões                      |
| `/api/estoque`                         | estoque                                    |
| `/api/compras`                         | compras                                    |
| `/api/faturamento`                     | faturamento                                |
| `/api/chat`                            | histórico do chat (tempo real via Socket.IO) |
| `/api/integracao`                      | integrações externas                       |
| `/api/autoatendimento` + `/api/public` | autoatendimento / self-order               |

---

## 7. Regras que não podem ser quebradas

1. Nunca expor o conteúdo de `server/.env` ou qualquer segredo.
2. Cadastro de usuário **não** aceita `role`, `is_admin` ou permissões vindas do corpo.
3. Toda query multi-tenant filtra por `company_id` **e** `deleted_at IS NULL`.
4. WebSocket só aceita conexão com token válido.
5. Upload exige `fileFilter` e limite de tamanho.
6. Login e rotas públicas sensíveis têm rate limiting.
7. Sem fallback hardcoded para `JWT_SECRET`.
8. Não usar Tailwind sem instalá-lo/configurá-lo por completo.

---

## 8. Pendências conhecidas

- Autoatendimento / self-order: o backend existe (`/api/public/self-order`).
  `AutoAtendimento.jsx` é a landing page e `SelfOrder.jsx` é a tela de autoatendimento
  funcional (catálogo, carrinho, checkout e envio de comprovante), integrada ao contrato
  real da API pública. Ainda em expansão: aprovação/rejeição pelo operador e histórico
  de pedidos do cliente.
- Chat/WebSocket: histórico por empresa e regras de exclusão de mensagens seguem
  em revisão.
- `server/database/**` contém scripts PostgreSQL legados, **desconectados** do boot
  e incompatíveis com o Azure SQL — não devem ser executados nem usados como schema.
- `client/src/pages/Finance.jsx` e `Products.jsx` são arquivos órfãos (não roteados);
  as telas ativas são `Financeiro.jsx` e `Catalogo.jsx`.
- `client/src/components/UserHeader.css` não é importado por nenhuma tela.