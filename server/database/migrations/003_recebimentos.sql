-- ============================================================================
-- 003_recebimentos.sql
-- ----------------------------------------------------------------------------
-- Registro de recebimento (baixa) de títulos a receber.
--
-- A partir deste lote, PAGO só existe quando há uma linha aqui: a baixa é
-- feita por FinanceiroRepository.registrarRecebimento (que grava o
-- recebimento e marca o título como PAGO na mesma transação) e nunca mais
-- por string de status_pagamento ("concluído"/"entregue") nem por nome de
-- coluna do kanban (ver resolveStatus em server/modules/financeiro/service.js).
--
-- A baixa é sempre total: o recebimento vale o valor do título. Pagamento
-- parcial não existe neste lote.
--
-- Idempotente (pode rodar em banco novo ou legado):
--   * tabela recebimentos              -> guardada por IF OBJECT_ID IS NULL
--   * índice por título                -> guardado por IF NOT EXISTS
--
-- Nunca há DROP destrutivo. Roda em transação (migrationRunner).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Tabela recebimentos
--   financial_record_id: título baixado (financial_records, só RECEITA)
--   valor:               valor recebido (= valor do título; baixa total)
--   forma_pagamento:     como foi pago (PIX, dinheiro, cartão...)
--   origem:              quem registrou a baixa (pedido_pago, pdv,
--                        autoatendimento, manual)
--   recebido_em:         quando o recebimento aconteceu
-- ----------------------------------------------------------------------------
IF OBJECT_ID(N'dbo.recebimentos', N'U') IS NULL
BEGIN
  CREATE TABLE recebimentos (
    id INT IDENTITY(1,1) PRIMARY KEY,
    financial_record_id INT NOT NULL,
    company_id INT NULL,
    valor DECIMAL(18,2) NOT NULL DEFAULT 0,
    forma_pagamento VARCHAR(100) NULL,
    origem VARCHAR(50) NOT NULL DEFAULT 'manual',
    observacao NVARCHAR(MAX) NULL,
    recebido_em DATETIME NOT NULL DEFAULT GETDATE(),
    created_at DATETIME NOT NULL DEFAULT GETDATE(),
    CONSTRAINT FK_recebimentos_financial_record FOREIGN KEY (financial_record_id) REFERENCES financial_records(id),
    CONSTRAINT FK_recebimentos_company FOREIGN KEY (company_id) REFERENCES companies(id)
  );
END;

-- Leitura do recebimento por título (idempotência da baixa: um título só
-- tem um recebimento; ver registrarRecebimento no repositório).
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_recebimentos_financial_record')
BEGIN
  CREATE INDEX idx_recebimentos_financial_record
    ON recebimentos (financial_record_id, company_id);
END;
