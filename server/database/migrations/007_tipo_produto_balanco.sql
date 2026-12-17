-- ============================================================================
-- 007_tipo_produto_balanco.sql
-- ----------------------------------------------------------------------------
-- Passo 4 do plano de realinhamento — completar o Estoque.
--
-- (a) Campo `tipo` no produto (produzido, matéria-prima, insumo, etc.):
--     coluna nova em `products` com CHECK e índice. Produtos existentes
--     recebem 'produzido' (padrão da coluna); o cadastro passa a aceitar
--     e validar o tipo (ver server/modules/estoque/tiposProduto.js).
--
-- (b) Balanço de estoque como fluxo (contagem → conferência → aplicação):
--     tabelas `balancos` e `balancos_itens`. A aplicação grava movimentos
--     tipo `inventario` (ou `ajuste` quando a contagem é zero) com
--     origem_tipo 'balanco' (ver server/modules/estoque/balancoService.js).
--
-- Idempotente (pode rodar em banco novo ou legado):
--   * coluna products.tipo            -> guardada por IF COL_LENGTH IS NULL
--   * CHECK CK_products_tipo          -> guardado por sys.check_constraints
--   * tabelas balancos/balancos_itens -> guardadas por IF OBJECT_ID IS NULL
--   * índices                         -> guardados por IF NOT EXISTS
--
-- Nunca há DROP destrutivo. Roda em transação (migrationRunner).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- (a) products.tipo
--     Valores: produzido | materia_prima | insumo | mercadoria | outro
--     (mesma lista de server/modules/estoque/tiposProduto.js).
-- ----------------------------------------------------------------------------
IF COL_LENGTH(N'products', N'tipo') IS NULL
BEGIN
  ALTER TABLE [products] ADD tipo VARCHAR(30) NOT NULL DEFAULT 'produzido';
END;
GO
-- GO obrigatório aqui: o SQL Server compila o lote inteiro antes de executar,
-- então o CHECK e o índice abaixo, que referenciam a coluna nova `tipo`,
-- precisam ficar em outro lote (sem isso: "Invalid column name 'tipo'").

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_products_tipo')
BEGIN
  ALTER TABLE [products] ADD CONSTRAINT CK_products_tipo
    CHECK (tipo IN ('produzido', 'materia_prima', 'insumo', 'mercadoria', 'outro'));
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_products_company_tipo')
BEGIN
  CREATE INDEX idx_products_company_tipo
    ON products (company_id, tipo, deleted_at);
END;

-- ----------------------------------------------------------------------------
-- Tabela balancos
--   status: EM_CONTAGEM (criado, contagem em andamento)
--           EM_CONFERENCIA (contagem fechada, aguardando conferência)
--           APLICADO (diferenças aplicadas no estoque via inventario/ajuste)
--           CANCELADO
--   armazem_id: depósito contado (um balanço cobre um depósito).
--   criado_por / conferido_por / aplicado_por: usuários de cada etapa.
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.balancos', N'U') IS NULL
BEGIN
  CREATE TABLE balancos (
    id INT IDENTITY(1,1) PRIMARY KEY,
    company_id INT NOT NULL,
    armazem_id INT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'EM_CONTAGEM',
    criado_por INT NULL,
    conferido_por INT NULL,
    aplicado_por INT NULL,
    observacoes NVARCHAR(MAX) NULL,
    aplicado_em DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME NOT NULL DEFAULT GETDATE(),
    deleted_at DATETIME NULL,
    CONSTRAINT FK_balancos_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_balancos_armazem FOREIGN KEY (armazem_id) REFERENCES armazens(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_balancos_company_status')
BEGIN
  CREATE INDEX idx_balancos_company_status
    ON balancos (company_id, status, deleted_at);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_balancos_armazem')
BEGIN
  CREATE INDEX idx_balancos_armazem
    ON balancos (armazem_id, deleted_at);
END;

-- ----------------------------------------------------------------------------
-- Tabela balancos_itens
--   quantidade_sistema: saldo físico no momento da criação do balanço
--                       (snapshot; a diferença é contada − sistema).
--   quantidade_contada: o que foi contado fisicamente.
--   A diferença NÃO é coluna: é calculada (contada − sistema) em
--   server/modules/estoque/balancoService.js (withDiferencas).
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.balancos_itens', N'U') IS NULL
BEGIN
  CREATE TABLE balancos_itens (
    id INT IDENTITY(1,1) PRIMARY KEY,
    balanco_id INT NOT NULL,
    company_id INT NOT NULL,
    product_id INT NOT NULL,
    quantidade_sistema DECIMAL(18,2) NOT NULL DEFAULT 0,
    quantidade_contada DECIMAL(18,2) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    CONSTRAINT FK_balancos_itens_balanco FOREIGN KEY (balanco_id) REFERENCES balancos(id),
    CONSTRAINT FK_balancos_itens_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_balancos_itens_produto FOREIGN KEY (product_id) REFERENCES products(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_balancos_itens_balanco')
BEGIN
  CREATE INDEX idx_balancos_itens_balanco
    ON balancos_itens (balanco_id, product_id);
END;
