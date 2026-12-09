-- ============================================================================
-- 009_permissoes.sql
-- ----------------------------------------------------------------------------
-- Permissões por usuário (Passo 6 do plano de realinhamento).
--
-- permissoes: catálogo de códigos `<modulo>.<recurso>.<acao>` (ex.:
-- `estoque.produto.criar`). É o que o painel de controle exibe e o que
-- `requirePermission` confere. Semear aqui mantém o catálogo do banco
-- igual ao catálogo estático de `server/utils/permissoes.js`.
--
-- usuario_permissoes: conjunto explícito de um usuário. Quando o usuário
-- tem linhas aqui E `users.permissoes_personalizadas = 1`, o login usa
-- exatamente este conjunto; sem flag, vale o pacote do cargo
-- (`ROLE_PERMISSIONS` em `server/utils/permissoes.js`).
--
-- users.permissoes_personalizadas: flag que distingue "nunca configurado
-- no painel" (0, segue o cargo) de "configurado" (1, vale o conjunto
-- gravado, mesmo que vazio).
--
-- De propósito FORA desta migration: códigos `financeiro.*`. As rotas do
-- financeiro ainda não têm `requirePermission` (Passo 5, em paralelo) —
-- semear o código sem enforcement faria o painel prometer algo que não
-- é cumprido. Entram no catálogo quando o enforcement chegar.
--
-- Idempotente (pode rodar em banco novo ou legado):
--   * tabelas permissoes, usuario_permissoes -> guardadas por
--     IF OBJECT_ID IS NULL
--   * coluna users.permissoes_personalizadas -> guardada por sys.columns
--   * seed do catálogo             -> INSERT ... WHERE NOT EXISTS
--
-- Nunca há DROP destrutivo. Roda em transação (migrationRunner).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Tabela permissoes
--   codigo:   `<modulo>.<recurso>.<acao>` (ex.: estoque.produto.criar)
--   modulo:   agrupamento do painel (integracao, pedidos, estoque, ...)
--   descricao: texto exibido no painel
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.permissoes', N'U') IS NULL
BEGIN
  CREATE TABLE permissoes (
    id INT IDENTITY(1,1) PRIMARY KEY,
    codigo VARCHAR(100) NOT NULL,
    modulo VARCHAR(50) NOT NULL,
    descricao NVARCHAR(255) NULL,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    CONSTRAINT UQ_permissoes_codigo UNIQUE (codigo)
  );
END;

-- ----------------------------------------------------------------------------
-- Tabela usuario_permissoes
--   user_id:       usuário dono do conjunto explícito
--   permissao_id:  código do catálogo
--   company_id:    empresa do usuário (isolamento multiempresa)
--   concedida_por: quem concedeu (usuário que salvou no painel)
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.usuario_permissoes', N'U') IS NULL
BEGIN
  CREATE TABLE usuario_permissoes (
    id INT IDENTITY(1,1) PRIMARY KEY,
    user_id INT NOT NULL,
    permissao_id INT NOT NULL,
    company_id INT NOT NULL,
    concedida_por INT NULL,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    CONSTRAINT UQ_usuario_permissoes UNIQUE (user_id, permissao_id),
    CONSTRAINT FK_usuario_permissoes_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT FK_usuario_permissoes_permissao FOREIGN KEY (permissao_id) REFERENCES permissoes(id) ON DELETE CASCADE,
    CONSTRAINT FK_usuario_permissoes_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_usuario_permissoes_concedida_por FOREIGN KEY (concedida_por) REFERENCES users(id)
  );
END;

-- (A constraint UNIQUE (user_id, permissao_id) já indexa a busca por
-- usuário; não é preciso índice separado.)

-- ----------------------------------------------------------------------------
-- Coluna users.permissoes_personalizadas
--   0 = nunca configurado no painel (vale o pacote do cargo)
--   1 = configurado no painel (vale o conjunto de usuario_permissoes)
-- ----------------------------------------------------------------------------
IF NOT EXISTS (
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID(N'dbo.users')
    AND name = N'permissoes_personalizadas'
)
BEGIN
  ALTER TABLE users
    ADD permissoes_personalizadas BIT NOT NULL DEFAULT 0;
END;

-- ----------------------------------------------------------------------------
-- Seed do catálogo (mesmos códigos de server/utils/permissoes.js).
-- Idempotente: só insere o código que ainda não existe.
-- ----------------------------------------------------------------------------
INSERT INTO permissoes (codigo, modulo, descricao)
SELECT v.codigo, v.modulo, v.descricao
FROM (VALUES
  (N'integracao.cliente.visualizar', N'integracao', N'Ver clientes'),
  (N'integracao.cliente.criar', N'integracao', N'Criar e editar clientes'),
  (N'integracao.cliente.remover', N'integracao', N'Excluir clientes'),
  (N'integracao.grupo.visualizar', N'integracao', N'Ver grupos de clientes'),
  (N'integracao.grupo.criar', N'integracao', N'Criar grupos de clientes'),
  (N'integracao.fornecedor.visualizar', N'integracao', N'Ver fornecedores'),
  (N'integracao.fornecedor.criar', N'integracao', N'Criar fornecedores'),
  (N'integracao.fornecedor.editar', N'integracao', N'Editar fornecedores'),
  (N'integracao.fornecedor.remover', N'integracao', N'Excluir fornecedores'),
  (N'integracao.usuario.visualizar', N'integracao', N'Ver usuários'),
  (N'integracao.usuario.gerenciar', N'integracao', N'Criar, editar e excluir usuários'),
  (N'integracao.permissoes.gerenciar', N'integracao', N'Gerenciar permissões por usuário'),
  (N'pedidos.visualizar', N'pedidos', N'Ver pedidos e o kanban'),
  (N'pedidos.criar', N'pedidos', N'Criar pedidos'),
  (N'pedidos.editar', N'pedidos', N'Editar pedidos e subtarefas'),
  (N'pedidos.mover', N'pedidos', N'Mover pedidos entre colunas'),
  (N'pedidos.remover', N'pedidos', N'Excluir pedidos'),
  (N'estoque.produto.visualizar', N'estoque', N'Ver produtos'),
  (N'estoque.produto.criar', N'estoque', N'Criar produtos'),
  (N'estoque.produto.editar', N'estoque', N'Editar produtos'),
  (N'estoque.produto.remover', N'estoque', N'Excluir produtos'),
  (N'estoque.armazem.visualizar', N'estoque', N'Ver armazéns'),
  (N'estoque.armazem.criar', N'estoque', N'Criar armazéns'),
  (N'estoque.saldo.visualizar', N'estoque', N'Ver saldos e movimentos'),
  (N'estoque.movimento.criar', N'estoque', N'Registrar movimentos de estoque'),
  (N'faturamento.visualizar', N'faturamento', N'Ver faturamentos'),
  (N'faturamento.criar', N'faturamento', N'Criar faturamentos'),
  (N'faturamento.editar', N'faturamento', N'Editar faturamentos'),
  (N'faturamento.remover', N'faturamento', N'Excluir faturamentos'),
  (N'compras.visualizar', N'compras', N'Ver compras'),
  (N'compras.criar', N'compras', N'Criar compras'),
  (N'compras.editar', N'compras', N'Editar compras'),
  (N'compras.remover', N'compras', N'Excluir compras'),
  (N'compras.aprovar', N'compras', N'Aprovar compras'),
  (N'compras.rejeitar', N'compras', N'Rejeitar compras'),
  (N'compras.receber', N'compras', N'Receber compras'),
  (N'industria.visualizar', N'industria', N'Ver fichas, ordens e planejamento'),
  (N'industria.criar', N'industria', N'Criar fichas e ordens'),
  (N'industria.editar', N'industria', N'Editar ordens (iniciar/cancelar)'),
  (N'industria.remover', N'industria', N'Excluir fichas')
) AS v(codigo, modulo, descricao)
WHERE NOT EXISTS (
  SELECT 1 FROM permissoes p WHERE p.codigo = v.codigo
);
