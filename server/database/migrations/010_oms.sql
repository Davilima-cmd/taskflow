-- ============================================================================
-- 010_oms.sql
-- ----------------------------------------------------------------------------
-- OMS / Logística (módulo 6, Épico 6 do PLANO_IMPLEMENTACAO_ERP.md).
--
-- Zona/Área/Ponto, Veículo/Motorista, Rota + paradas (expedição com state
-- machine), Carga/Ordem de Separação.
--
-- A Agenda de Distribuição NÃO tem tabela própria: ela é uma leitura
-- derivada do doc. saída (ver server/modules/oms/repository.js,
-- listPedidosProntos) — o doc. saída é o que marca o pedido como pronto
-- para expedição, e a agenda não duplica esse estado. A parada da rota
-- guarda o snapshot do endereço de entrega (tasks e customers não têm
-- endereço no schema — ver migration 001): o endereço vem do payload, do
-- ponto, ou do cadastro do cliente (clientes.endereco, por nome).
--
-- State machine da expedição (por parada):
--   AGENDADO → SEPARADO → CARREGADO → EM_ROTA → ENTREGUE
--   CANCELADO a partir de AGENDADO, SEPARADO, CARREGADO ou EM_ROTA.
-- Rota: PLANEJADA → EM_ANDAMENTO → CONCLUIDA (CANCELADA a partir de
-- PLANEJADA ou EM_ANDAMENTO). Separação: ABERTA → EM_SEPARACAO →
-- SEPARADA (CANCELADA a partir de ABERTA ou EM_SEPARACAO).
-- Regras puras em server/modules/oms/domain.js.
--
-- Idempotente (pode rodar em banco novo ou legado):
--   * tabelas oms_*        -> guardadas por IF OBJECT_ID IS NULL
--   * índices              -> guardados por IF NOT EXISTS
--
-- Nunca há DROP destrutivo. Roda em transação (migrationRunner).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Tabela oms_zonas
--   ordem: ordem de atendimento da zona na montagem da rota
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.oms_zonas', N'U') IS NULL
BEGIN
  CREATE TABLE oms_zonas (
    id INT IDENTITY(1,1) PRIMARY KEY,
    company_id INT NOT NULL,
    nome NVARCHAR(255) NOT NULL,
    ordem INT NOT NULL DEFAULT 0,
    ativa BIT NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME NOT NULL DEFAULT GETDATE(),
    deleted_at DATETIME NULL,
    CONSTRAINT FK_oms_zonas_company FOREIGN KEY (company_id) REFERENCES companies(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_oms_zonas_company')
BEGIN
  CREATE INDEX idx_oms_zonas_company
    ON oms_zonas (company_id, ativa, deleted_at);
END;

-- ----------------------------------------------------------------------------
-- Tabela oms_areas
--   área dentro de uma zona (ex.: bairro/região)
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.oms_areas', N'U') IS NULL
BEGIN
  CREATE TABLE oms_areas (
    id INT IDENTITY(1,1) PRIMARY KEY,
    company_id INT NOT NULL,
    zona_id INT NOT NULL,
    nome NVARCHAR(255) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME NOT NULL DEFAULT GETDATE(),
    deleted_at DATETIME NULL,
    CONSTRAINT FK_oms_areas_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_oms_areas_zona FOREIGN KEY (zona_id) REFERENCES oms_zonas(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_oms_areas_zona')
BEGIN
  CREATE INDEX idx_oms_areas_zona
    ON oms_areas (company_id, zona_id, deleted_at);
END;

-- ----------------------------------------------------------------------------
-- Tabela oms_pontos
--   ponto de entrega: endereço fixo com coordenadas opcionais (o mapa do
--   motorista usa latitude/longitude quando existem; sem elas, a rota
--   usa o endereço de texto nos links do Google Maps)
--   cliente_id: cliente do cadastro (clientes.endereco) — anulável
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.oms_pontos', N'U') IS NULL
BEGIN
  CREATE TABLE oms_pontos (
    id INT IDENTITY(1,1) PRIMARY KEY,
    company_id INT NOT NULL,
    area_id INT NULL,
    cliente_id INT NULL,
    nome NVARCHAR(255) NOT NULL,
    endereco NVARCHAR(MAX) NULL,
    latitude DECIMAL(10,7) NULL,
    longitude DECIMAL(10,7) NULL,
    ativo BIT NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME NOT NULL DEFAULT GETDATE(),
    deleted_at DATETIME NULL,
    CONSTRAINT FK_oms_pontos_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_oms_pontos_area FOREIGN KEY (area_id) REFERENCES oms_areas(id),
    CONSTRAINT FK_oms_pontos_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_oms_pontos_area')
BEGIN
  CREATE INDEX idx_oms_pontos_area
    ON oms_pontos (company_id, area_id, deleted_at);
END;

-- ----------------------------------------------------------------------------
-- Tabela oms_veiculos
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.oms_veiculos', N'U') IS NULL
BEGIN
  CREATE TABLE oms_veiculos (
    id INT IDENTITY(1,1) PRIMARY KEY,
    company_id INT NOT NULL,
    placa VARCHAR(20) NOT NULL,
    modelo NVARCHAR(255) NULL,
    capacidade_kg DECIMAL(10,2) NULL,
    ativo BIT NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME NOT NULL DEFAULT GETDATE(),
    deleted_at DATETIME NULL,
    CONSTRAINT FK_oms_veiculos_company FOREIGN KEY (company_id) REFERENCES companies(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_oms_veiculos_company')
BEGIN
  CREATE INDEX idx_oms_veiculos_company
    ON oms_veiculos (company_id, ativo, deleted_at);
END;

-- ----------------------------------------------------------------------------
-- Tabela oms_motoristas
--   usuario_id: usuário do login vinculado ao motorista — é o que o app do
--   motorista usa para achar "minha rota" (ver rotaDoMotorista).
--   veiculo_id: veículo habitual do motorista — anulável
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.oms_motoristas', N'U') IS NULL
BEGIN
  CREATE TABLE oms_motoristas (
    id INT IDENTITY(1,1) PRIMARY KEY,
    company_id INT NOT NULL,
    usuario_id INT NULL,
    veiculo_id INT NULL,
    nome NVARCHAR(255) NOT NULL,
    telefone VARCHAR(50) NULL,
    ativo BIT NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME NOT NULL DEFAULT GETDATE(),
    deleted_at DATETIME NULL,
    CONSTRAINT FK_oms_motoristas_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_oms_motoristas_usuario FOREIGN KEY (usuario_id) REFERENCES users(id),
    CONSTRAINT FK_oms_motoristas_veiculo FOREIGN KEY (veiculo_id) REFERENCES oms_veiculos(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_oms_motoristas_usuario')
BEGIN
  CREATE INDEX idx_oms_motoristas_usuario
    ON oms_motoristas (company_id, usuario_id, deleted_at);
END;

-- ----------------------------------------------------------------------------
-- Tabela oms_rotas
--   data_rota: dia da distribuição (DATE)
--   status: PLANEJADA, EM_ANDAMENTO, CONCLUIDA, CANCELADA
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.oms_rotas', N'U') IS NULL
BEGIN
  CREATE TABLE oms_rotas (
    id INT IDENTITY(1,1) PRIMARY KEY,
    company_id INT NOT NULL,
    nome NVARCHAR(255) NULL,
    data_rota DATE NOT NULL,
    zona_id INT NULL,
    veiculo_id INT NULL,
    motorista_id INT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PLANEJADA',
    observacoes NVARCHAR(MAX) NULL,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME NOT NULL DEFAULT GETDATE(),
    deleted_at DATETIME NULL,
    CONSTRAINT FK_oms_rotas_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_oms_rotas_zona FOREIGN KEY (zona_id) REFERENCES oms_zonas(id),
    CONSTRAINT FK_oms_rotas_veiculo FOREIGN KEY (veiculo_id) REFERENCES oms_veiculos(id),
    CONSTRAINT FK_oms_rotas_motorista FOREIGN KEY (motorista_id) REFERENCES oms_motoristas(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_oms_rotas_company_data')
BEGIN
  CREATE INDEX idx_oms_rotas_company_data
    ON oms_rotas (company_id, data_rota, status, deleted_at);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_oms_rotas_motorista')
BEGIN
  CREATE INDEX idx_oms_rotas_motorista
    ON oms_rotas (company_id, motorista_id, status, deleted_at);
END;

-- ----------------------------------------------------------------------------
-- Tabela oms_rota_paradas
--   uma parada por pedido na rota (um pedido não se repete na mesma rota)
--   status_entrega: AGENDADO, SEPARADO, CARREGADO, EM_ROTA, ENTREGUE,
--     CANCELADO (state machine da expedição — ver oms/domain.js)
--   endereco/latitude/longitude: snapshot da entrega (ver cabeçalho)
--   data_entrega_prevista: prazo do pedido (tasks.due_date, AAAA-MM-DD)
--   entregue_em: carimbado quando a entrega vira ENTREGUE
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.oms_rota_paradas', N'U') IS NULL
BEGIN
  CREATE TABLE oms_rota_paradas (
    id INT IDENTITY(1,1) PRIMARY KEY,
    company_id INT NOT NULL,
    rota_id INT NOT NULL,
    pedido_id INT NOT NULL,
    documento_saida_id INT NULL,
    ponto_id INT NULL,
    posicao INT NOT NULL DEFAULT 0,
    status_entrega VARCHAR(20) NOT NULL DEFAULT 'AGENDADO',
    endereco NVARCHAR(MAX) NULL,
    latitude DECIMAL(10,7) NULL,
    longitude DECIMAL(10,7) NULL,
    data_entrega_prevista DATE NULL,
    entregue_em DATETIME NULL,
    observacao NVARCHAR(MAX) NULL,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME NOT NULL DEFAULT GETDATE(),
    deleted_at DATETIME NULL,
    CONSTRAINT FK_oms_rota_paradas_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_oms_rota_paradas_rota FOREIGN KEY (rota_id) REFERENCES oms_rotas(id),
    CONSTRAINT FK_oms_rota_paradas_pedido FOREIGN KEY (pedido_id) REFERENCES tasks(id),
    CONSTRAINT FK_oms_rota_paradas_documento FOREIGN KEY (documento_saida_id) REFERENCES documentos_saida(id),
    CONSTRAINT FK_oms_rota_paradas_ponto FOREIGN KEY (ponto_id) REFERENCES oms_pontos(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_oms_rota_paradas_rota')
BEGIN
  CREATE INDEX idx_oms_rota_paradas_rota
    ON oms_rota_paradas (rota_id, posicao, deleted_at);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_oms_rota_paradas_pedido')
BEGIN
  CREATE INDEX idx_oms_rota_paradas_pedido
    ON oms_rota_paradas (company_id, pedido_id, status_entrega, deleted_at);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'uq_oms_rota_paradas_rota_pedido')
BEGIN
  CREATE UNIQUE INDEX uq_oms_rota_paradas_rota_pedido
    ON oms_rota_paradas (rota_id, pedido_id);
END;

-- ----------------------------------------------------------------------------
-- Tabela oms_ordens_separacao
--   carga/ordem de separação de uma rota
--   status: ABERTA, EM_SEPARACAO, SEPARADA, CANCELADA
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.oms_ordens_separacao', N'U') IS NULL
BEGIN
  CREATE TABLE oms_ordens_separacao (
    id INT IDENTITY(1,1) PRIMARY KEY,
    company_id INT NOT NULL,
    rota_id INT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ABERTA',
    responsavel NVARCHAR(255) NULL,
    observacoes NVARCHAR(MAX) NULL,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME NOT NULL DEFAULT GETDATE(),
    deleted_at DATETIME NULL,
    CONSTRAINT FK_oms_ordens_separacao_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_oms_ordens_separacao_rota FOREIGN KEY (rota_id) REFERENCES oms_rotas(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_oms_ordens_separacao_rota')
BEGIN
  CREATE INDEX idx_oms_ordens_separacao_rota
    ON oms_ordens_separacao (company_id, rota_id, status, deleted_at);
END;

-- ----------------------------------------------------------------------------
-- Tabela oms_ordem_separacao_itens
--   um item por item de pedido da rota (quantidade pedida × separada)
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.oms_ordem_separacao_itens', N'U') IS NULL
BEGIN
  CREATE TABLE oms_ordem_separacao_itens (
    id INT IDENTITY(1,1) PRIMARY KEY,
    ordem_separacao_id INT NOT NULL,
    company_id INT NOT NULL,
    pedido_id INT NOT NULL,
    documento_saida_id INT NULL,
    product_id INT NULL,
    product_name NVARCHAR(255) NOT NULL DEFAULT '',
    quantidade DECIMAL(18,2) NOT NULL DEFAULT 0,
    quantidade_separada DECIMAL(18,2) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    CONSTRAINT FK_oms_ordem_separacao_itens_ordem FOREIGN KEY (ordem_separacao_id) REFERENCES oms_ordens_separacao(id),
    CONSTRAINT FK_oms_ordem_separacao_itens_company FOREIGN KEY (company_id) REFERENCES companies(id),
    CONSTRAINT FK_oms_ordem_separacao_itens_pedido FOREIGN KEY (pedido_id) REFERENCES tasks(id),
    CONSTRAINT FK_oms_ordem_separacao_itens_produto FOREIGN KEY (product_id) REFERENCES products(id)
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_oms_ordem_separacao_itens_ordem')
BEGIN
  CREATE INDEX idx_oms_ordem_separacao_itens_ordem
    ON oms_ordem_separacao_itens (ordem_separacao_id, pedido_id);
END;
