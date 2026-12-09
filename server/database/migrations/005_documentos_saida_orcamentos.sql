-- ============================================================================
-- 005_documentos_saida_orcamentos.sql
-- ----------------------------------------------------------------------------
-- Documento de saída (elo do faturamento) + orçamento.
--
-- documentos_saida: a saída de mercadoria do pedido. Referência ao pedido
-- (tasks) e à ordem de produção (ordem_producao_id, ANULÁVEL: o módulo
-- Indústria ainda não existe, então hoje não há ordem para referenciar).
-- É a saída que baixa o estoque (convertendo a reserva) e cria o título
-- a receber no financeiro — o financeiro passa a nascer daqui, não do
-- pedido (ver server/modules/documentos_saida/service.js).
--
-- orcamentos: entidade simples (vendedor, cliente, itens) com conversão
-- orçamento → pedido (ver server/modules/orcamentos/service.js).
--
-- Idempotente (pode rodar em banco novo ou legado):
--   * tabelas documentos_saida, documentos_saida_itens, orcamentos,
--     orcamentos_itens -> guardadas por IF OBJECT_ID IS NULL
--   * índices                      -> guardados por IF NOT EXISTS
--
-- Nunca há DROP destrutivo. Roda em transação (migrationRunner).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Tabela documentos_saida
--   pedido_id:         pedido (task) que originou a saída
--   ordem_producao_id: ordem de produção (Indústria — ainda não existe;
--                      por isso a coluna é anulável e SEM foreign key)
--   status:            EMITIDO (cancelamento de saída fica para depois)
--   sem_ordem_producao: saída emitida sem checagem de ordem de produção
--                      (flag explícito; ver verificarOrdemProducao)
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.documentos_saida', N'U') IS NULL
BEGIN
  CREATE TABLE documentos_saida (
    id INT IDENTITY(1,1) PRIMARY KEY,
    company_id INT NOT NULL,
    pedido_id INT NOT NULL,
    ordem_producao_id INT NULL,
    cliente NVARCHAR(255) NULL,
    vendedor NVARCHAR(255) NULL,
    valor_total DECIMAL(18,2) NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'EMITIDO',
    sem_ordem_producao BIT NOT NULL DEFAULT 0,
    data_emissao DATETIME NOT NULL DEFAULT GETDATE(),
    observacoes NVARCHAR(MAX) NULL,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME NOT NULL DEFAULT GETDATE(),
    deleted_at DATETIME NULL,
    CONSTRAINT FK_documentos_saida_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_documentos_saida_pedido FOREIGN KEY (pedido_id) REFERENCES tasks(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_documentos_saida_pedido')
BEGIN
  CREATE INDEX idx_documentos_saida_pedido
    ON documentos_saida (company_id, pedido_id, deleted_at);
END;

-- ----------------------------------------------------------------------------
-- Tabela documentos_saida_itens
--   armazem_id: depósito de onde saiu a mercadoria (o mesmo da reserva)
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.documentos_saida_itens', N'U') IS NULL
BEGIN
  CREATE TABLE documentos_saida_itens (
    id INT IDENTITY(1,1) PRIMARY KEY,
    documento_saida_id INT NOT NULL,
    company_id INT NOT NULL,
    product_id INT NULL,
    product_name NVARCHAR(255) NOT NULL DEFAULT '',
    armazem_id INT NULL,
    quantidade DECIMAL(18,2) NOT NULL DEFAULT 0,
    preco_unitario DECIMAL(18,2) NOT NULL DEFAULT 0,
    subtotal DECIMAL(18,2) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    CONSTRAINT FK_documentos_saida_itens_documento FOREIGN KEY (documento_saida_id) REFERENCES documentos_saida(id),
    CONSTRAINT FK_documentos_saida_itens_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_documentos_saida_itens_produto FOREIGN KEY (product_id) REFERENCES products(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_documentos_saida_itens_documento')
BEGIN
  CREATE INDEX idx_documentos_saida_itens_documento
    ON documentos_saida_itens (documento_saida_id, product_id);
END;

-- ----------------------------------------------------------------------------
-- Tabela orcamentos
--   status: ABERTO (padrão), APROVADO, RECUSADO, CONVERTIDO
--   pedido_id: pedido criado na conversão (NULL até converter)
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.orcamentos', N'U') IS NULL
BEGIN
  CREATE TABLE orcamentos (
    id INT IDENTITY(1,1) PRIMARY KEY,
    company_id INT NOT NULL,
    vendedor NVARCHAR(255) NULL,
    cliente NVARCHAR(255) NULL,
    customer_id INT NULL,
    seller_id INT NULL,
    valor_total DECIMAL(18,2) NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'ABERTO',
    validade DATE NULL,
    pedido_id INT NULL,
    observacoes NVARCHAR(MAX) NULL,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME NOT NULL DEFAULT GETDATE(),
    deleted_at DATETIME NULL,
    CONSTRAINT FK_orcamentos_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_orcamentos_pedido FOREIGN KEY (pedido_id) REFERENCES tasks(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_orcamentos_company_status')
BEGIN
  CREATE INDEX idx_orcamentos_company_status
    ON orcamentos (company_id, status, deleted_at);
END;

-- ----------------------------------------------------------------------------
-- Tabela orcamentos_itens
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.orcamentos_itens', N'U') IS NULL
BEGIN
  CREATE TABLE orcamentos_itens (
    id INT IDENTITY(1,1) PRIMARY KEY,
    orcamento_id INT NOT NULL,
    company_id INT NOT NULL,
    product_id INT NULL,
    product_name NVARCHAR(255) NOT NULL DEFAULT '',
    quantidade DECIMAL(18,2) NOT NULL DEFAULT 0,
    preco_unitario DECIMAL(18,2) NOT NULL DEFAULT 0,
    subtotal DECIMAL(18,2) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    CONSTRAINT FK_orcamentos_itens_orcamento FOREIGN KEY (orcamento_id) REFERENCES orcamentos(id),
    CONSTRAINT FK_orcamentos_itens_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_orcamentos_itens_produto FOREIGN KEY (product_id) REFERENCES products(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_orcamentos_itens_orcamento')
BEGIN
  CREATE INDEX idx_orcamentos_itens_orcamento
    ON orcamentos_itens (orcamento_id, product_id);
END;
