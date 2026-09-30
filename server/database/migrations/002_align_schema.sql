-- ============================================================================
-- 002_align_schema.sql
-- ----------------------------------------------------------------------------
-- Fecha lacunas entre o SCHEMA REAL (banco legado) e o SCHEMA ESPERADO pelo
-- código do ERP. A baseline (001) reproduz o DDL histórico do initDb antigo;
-- este arquivo corrige as ausências que o código atual exige mas que o banco
-- legado nunca recebeu.
--
-- Idempotente (pode rodar em banco novo ou legado):
--   * armazem_id em saldos_estoque   -> guardado por IF COL_LENGTH IS NULL
--   * tabela faturamentos            -> guardada por IF OBJECT_ID IS NULL
--   * FK / índice em faturamentos    -> guardados por IF NOT EXISTS
--
-- Nunca há DROP destrutivo. Roda em transação (migrationRunner).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- (a) saldos_estoque.armazem_id
--     O repositório de estoque (server/modules/estoque/repository.js) lê e
--     grava `armazem_id` em saldos_estoque (_loadSaldo/_saveSaldo). A baseline
--     001 não criava essa coluna e o banco legado a perdeu -> queries de
--     estoque falham com "Invalid column name 'armazem_id'".
-- ----------------------------------------------------------------------------
IF COL_LENGTH(N'saldos_estoque', N'armazem_id') IS NULL
BEGIN
  ALTER TABLE [saldos_estoque] ADD armazem_id INT NULL;
END;

-- Índice de leitura do saldo por (empresa, produto, depósito): evita scan
-- nas consultas de saldo/reserva (consultas mais quentes do módulo).
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_saldos_company_product_armazem')
BEGIN
  CREATE INDEX idx_saldos_company_product_armazem
    ON saldos_estoque (company_id, product_id, armazem_id);
END;

-- ----------------------------------------------------------------------------
-- (b) Tabela faturamentos
--     O módulo de faturamento (server/modules/faturamento/*) e as notificações
--     leem/gravam em `faturamentos`, mas nenhuma migration nem o initDb antigo
--     criava a tabela -> endpoints de faturamento e o resumo de atrasados
--     falham em runtime.
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.faturamentos', N'U') IS NULL
BEGIN
  CREATE TABLE faturamentos (
    id INT IDENTITY(1,1) PRIMARY KEY,
    company_id INT NULL,
    cliente VARCHAR(255) NOT NULL,
    documento VARCHAR(255) NULL,
    valor_total DECIMAL(18,2) NOT NULL DEFAULT 0,
    status VARCHAR(50) NOT NULL DEFAULT 'PENDENTE',
    vencimento DATETIME NULL,
    observacoes NVARCHAR(MAX) NULL,
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME NOT NULL DEFAULT GETDATE(),
    deleted_at DATETIME NULL,
    CONSTRAINT FK_faturamentos_company FOREIGN KEY (company_id) REFERENCES companies(id)
  );
END;

-- Performance de list/summary (filtro por company_id + status + soft delete).
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_faturamentos_company_status')
BEGIN
  CREATE INDEX idx_faturamentos_company_status
    ON faturamentos (company_id, status, deleted_at);
END;
