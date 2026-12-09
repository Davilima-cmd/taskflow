-- ============================================================================
-- 006_industria.sql
-- ----------------------------------------------------------------------------
-- Módulo Indústria (passo 3 do plano de realinhamento): ordem de produção,
-- ficha técnica (BOM) e apontamento de produção finalizada.
--
-- fichas_tecnicas + ficha_tecnica_insumos: a receita do produto acabado —
-- produto → insumos + quantidade por unidade. Só uma ficha ativa por
-- produto (criar uma nova desativa a anterior e soma a versão; ver
-- server/modules/industria/service.js).
--
-- ordens_producao: pedido de venda → ordem (produto, quantidade, status).
-- ABERTA → EM_PRODUCAO → FINALIZADA; CANCELADA a partir de ABERTA ou
-- EM_PRODUCAO. quantidade_finalizada é o contador alimentado pelos
-- apontamentos (o doc. saída consulta a soma dos apontamentos; ver
-- verificarOrdemProducao em documentos_saida/service.js).
--
-- ordem_producao_insumos: foto dos insumos calculados ao abrir a ordem
-- (quantidade do produto × ficha técnica) com a disponibilidade no
-- momento do cálculo — é a necessidade que o planejamento agrega.
--
-- apontamentos_producao: produção finalizada por ordem. Cada apontamento
-- dá entrada do produto acabado no estoque (movimento `entrada`, origem
-- `ordem_producao`) e é isso que libera o doc. saída a vender.
--
-- Idempotente (pode rodar em banco novo ou legado):
--   * tabelas -> guardadas por IF OBJECT_ID IS NULL
--   * índices  -> guardados por IF NOT EXISTS
--   * FK documentos_saida.ordem_producao_id -> guardada por IF NOT EXISTS
--     (a coluna já existe desde a 005, anulável e sem FK porque a
--     Indústria ainda não existia)
--
-- Nunca há DROP destrutivo. Roda em transação (migrationRunner).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Tabela fichas_tecnicas
--   produto_id: produto acabado da receita
--   versao:     incrementada a cada nova ficha ativa do mesmo produto
--   ativa:      só uma ficha ativa por produto (regra de serviço)
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.fichas_tecnicas', N'U') IS NULL
BEGIN
  CREATE TABLE fichas_tecnicas (
    id INT IDENTITY(1,1) PRIMARY KEY,
    company_id INT NOT NULL,
    produto_id INT NOT NULL,
    nome NVARCHAR(255) NULL,
    versao INT NOT NULL DEFAULT 1,
    ativa BIT NOT NULL DEFAULT 1,
    observacoes NVARCHAR(MAX) NULL,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME NOT NULL DEFAULT GETDATE(),
    deleted_at DATETIME NULL,
    CONSTRAINT FK_fichas_tecnicas_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_fichas_tecnicas_produto FOREIGN KEY (produto_id) REFERENCES products(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_fichas_tecnicas_produto')
BEGIN
  CREATE INDEX idx_fichas_tecnicas_produto
    ON fichas_tecnicas (company_id, produto_id, ativa, deleted_at);
END;

-- ----------------------------------------------------------------------------
-- Tabela ficha_tecnica_insumos
--   quantidade_por_unidade: quanto do insumo vai em UMA unidade do produto
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.ficha_tecnica_insumos', N'U') IS NULL
BEGIN
  CREATE TABLE ficha_tecnica_insumos (
    id INT IDENTITY(1,1) PRIMARY KEY,
    ficha_tecnica_id INT NOT NULL,
    company_id INT NOT NULL,
    insumo_produto_id INT NOT NULL,
    quantidade_por_unidade DECIMAL(18,4) NOT NULL DEFAULT 0,
    unidade VARCHAR(20) NULL,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    CONSTRAINT FK_ficha_tecnica_insumos_ficha FOREIGN KEY (ficha_tecnica_id) REFERENCES fichas_tecnicas(id),
    CONSTRAINT FK_ficha_tecnica_insumos_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_ficha_tecnica_insumos_insumo FOREIGN KEY (insumo_produto_id) REFERENCES products(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_ficha_tecnica_insumos_ficha')
BEGIN
  CREATE INDEX idx_ficha_tecnica_insumos_ficha
    ON ficha_tecnica_insumos (ficha_tecnica_id, insumo_produto_id);
END;

-- ----------------------------------------------------------------------------
-- Tabela ordens_producao
--   pedido_id:            pedido de venda que gerou a ordem (NULL na ordem
--                         manual, criada sem pedido)
--   quantidade:           quantidade do produto a produzir
--   quantidade_finalizada: contador alimentado pelos apontamentos
--   status:               ABERTA, EM_PRODUCAO, FINALIZADA, CANCELADA
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.ordens_producao', N'U') IS NULL
BEGIN
  CREATE TABLE ordens_producao (
    id INT IDENTITY(1,1) PRIMARY KEY,
    company_id INT NOT NULL,
    pedido_id INT NULL,
    produto_id INT NOT NULL,
    quantidade DECIMAL(18,2) NOT NULL DEFAULT 0,
    quantidade_finalizada DECIMAL(18,2) NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'ABERTA',
    observacoes NVARCHAR(MAX) NULL,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME NOT NULL DEFAULT GETDATE(),
    deleted_at DATETIME NULL,
    CONSTRAINT FK_ordens_producao_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_ordens_producao_pedido FOREIGN KEY (pedido_id) REFERENCES tasks(id),
    CONSTRAINT FK_ordens_producao_produto FOREIGN KEY (produto_id) REFERENCES products(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_ordens_producao_status')
BEGIN
  CREATE INDEX idx_ordens_producao_status
    ON ordens_producao (company_id, status, deleted_at);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_ordens_producao_pedido')
BEGIN
  CREATE INDEX idx_ordens_producao_pedido
    ON ordens_producao (company_id, pedido_id, deleted_at);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_ordens_producao_produto')
BEGIN
  CREATE INDEX idx_ordens_producao_produto
    ON ordens_producao (company_id, produto_id, deleted_at);
END;

-- ----------------------------------------------------------------------------
-- Tabela ordem_producao_insumos
--   Foto dos insumos da ordem no momento do cálculo (abrir a ordem):
--   quantidade_necessaria = quantidade restante × ficha técnica;
--   quantidade_disponivel / quantidade_falta = estoque no momento.
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.ordem_producao_insumos', N'U') IS NULL
BEGIN
  CREATE TABLE ordem_producao_insumos (
    id INT IDENTITY(1,1) PRIMARY KEY,
    ordem_producao_id INT NOT NULL,
    company_id INT NOT NULL,
    insumo_produto_id INT NOT NULL,
    quantidade_necessaria DECIMAL(18,4) NOT NULL DEFAULT 0,
    quantidade_disponivel DECIMAL(18,4) NOT NULL DEFAULT 0,
    quantidade_falta DECIMAL(18,4) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    CONSTRAINT FK_ordem_producao_insumos_ordem FOREIGN KEY (ordem_producao_id) REFERENCES ordens_producao(id),
    CONSTRAINT FK_ordem_producao_insumos_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_ordem_producao_insumos_insumo FOREIGN KEY (insumo_produto_id) REFERENCES products(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_ordem_producao_insumos_ordem')
BEGIN
  CREATE INDEX idx_ordem_producao_insumos_ordem
    ON ordem_producao_insumos (ordem_producao_id, insumo_produto_id);
END;

-- ----------------------------------------------------------------------------
-- Tabela apontamentos_producao
--   quantidade_finalizada: quanto foi produzido neste apontamento
--   armazem_id: depósito onde o produto acabado entrou no estoque
--   (a checagem do doc. saída soma esta coluna por produto; ver
--   verificarOrdemProducao em documentos_saida/service.js)
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.apontamentos_producao', N'U') IS NULL
BEGIN
  CREATE TABLE apontamentos_producao (
    id INT IDENTITY(1,1) PRIMARY KEY,
    company_id INT NOT NULL,
    ordem_producao_id INT NOT NULL,
    quantidade_finalizada DECIMAL(18,2) NOT NULL DEFAULT 0,
    armazem_id INT NULL,
    usuario_id INT NULL,
    data_apontamento DATETIME NOT NULL DEFAULT GETDATE(),
    observacoes NVARCHAR(MAX) NULL,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    CONSTRAINT FK_apontamentos_producao_ordem FOREIGN KEY (ordem_producao_id) REFERENCES ordens_producao(id),
    CONSTRAINT FK_apontamentos_producao_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_apontamentos_producao_armazem FOREIGN KEY (armazem_id) REFERENCES armazens(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_apontamentos_producao_ordem')
BEGIN
  CREATE INDEX idx_apontamentos_producao_ordem
    ON apontamentos_producao (ordem_producao_id, created_at);
END;

-- ----------------------------------------------------------------------------
-- FK documentos_saida.ordem_producao_id → ordens_producao(id)
--   A coluna existe desde a 005 (anulável, sem FK porque a Indústria ainda
--   não existia). Agora a tabela existe: liga as duas.
-- ----------------------------------------------------------------------------
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_documentos_saida_ordem_producao')
BEGIN
  ALTER TABLE documentos_saida
    ADD CONSTRAINT FK_documentos_saida_ordem_producao
    FOREIGN KEY (ordem_producao_id) REFERENCES ordens_producao(id);
END;
