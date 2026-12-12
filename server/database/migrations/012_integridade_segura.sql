-- ============================================================================
-- 012_integridade_segura.sql
-- ----------------------------------------------------------------------------
-- Parte segura da revisão de tabelas de 2026-12-11 (seção 5.1 do relatório
-- REVISAO-TABELAS-DB.md), reduzida ao que não muda regra de negócio e não
-- depende de decisão do Davi. Ficam FORA, de propósito:
--   * customers x clientes (decisão de entidade canônica pendente);
--   * DROP de users.password (exige confirmar antes que está vazia);
--   * FKs compostas multi-tenant, CHECKs de status, troca de tipos;
--   * UNIQUE em settings (company_id, [key]) — não achei quem escreve em
--     settings no código; sem conhecer o escritor, não travo a tabela.
--
-- Por que ANTES do primeiro deploy: num banco novo as tabelas estão vazias,
-- os UNIQUEs entram sem auditoria de duplicados e o sistema já nasce
-- protegido. Depois que houver dado real, cada UNIQUE exige limpar
-- duplicados antes — as pré-checagens abaixo abortam com mensagem clara
-- nesse caso, em vez de falhar no meio da criação do índice.
--
-- Idempotente: guards por sys.indexes; pode rodar em banco novo ou legado.
-- Roda em transação (migrationRunner). Não testado contra SQL Server real:
-- validar no primeiro boot do banco de teste (Azure SQL free) antes de
-- qualquer banco com dado que importe.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Idempotência financeira: um título, uma baixa.
--    O código já promete isso (registrarRecebimento/registrarPagamento:
--    "um título só tem um recebimento/pagamento", baixa sempre total), mas
--    só o comentário garantia — um retry concorrente gravava duas baixas.
--    Se um dia existir baixa parcial, estes dois índices são o ponto a rever.
-- ----------------------------------------------------------------------------
IF EXISTS (
  SELECT financial_record_id FROM dbo.recebimentos
  GROUP BY financial_record_id HAVING COUNT(*) > 1
)
  THROW 51001, '012: recebimentos duplicados por titulo; limpar antes do UNIQUE.', 1;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE object_id = OBJECT_ID(N'dbo.recebimentos')
    AND name = N'uq_recebimentos_titulo'
)
BEGIN
  CREATE UNIQUE INDEX uq_recebimentos_titulo
    ON dbo.recebimentos (financial_record_id);
END;

IF EXISTS (
  SELECT financial_record_id FROM dbo.pagamentos
  GROUP BY financial_record_id HAVING COUNT(*) > 1
)
  THROW 51002, '012: pagamentos duplicados por titulo; limpar antes do UNIQUE.', 1;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE object_id = OBJECT_ID(N'dbo.pagamentos')
    AND name = N'uq_pagamentos_titulo'
)
BEGIN
  CREATE UNIQUE INDEX uq_pagamentos_titulo
    ON dbo.pagamentos (financial_record_id);
END;

-- Backfill de company_id das baixas a partir do título (coluna nasceu
-- anulável nas migrations 003/008). Só preenche onde está NULL; o
-- NOT NULL fica para depois de confirmar que não sobra órfão.
UPDATE r
SET r.company_id = f.company_id
FROM dbo.recebimentos r
JOIN dbo.financial_records f ON f.id = r.financial_record_id
WHERE r.company_id IS NULL AND f.company_id IS NOT NULL;

UPDATE p
SET p.company_id = f.company_id
FROM dbo.pagamentos p
JOIN dbo.financial_records f ON f.id = p.financial_record_id
WHERE p.company_id IS NULL AND f.company_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 2. Conciliação OFX: um título casa com no máximo uma linha do extrato.
-- ----------------------------------------------------------------------------
IF EXISTS (
  SELECT financial_record_id FROM dbo.ofx_linhas
  WHERE financial_record_id IS NOT NULL
  GROUP BY financial_record_id HAVING COUNT(*) > 1
)
  THROW 51003, '012: titulo casado com mais de uma linha OFX; revisar antes do UNIQUE.', 1;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE object_id = OBJECT_ID(N'dbo.ofx_linhas')
    AND name = N'uq_ofx_linhas_titulo'
)
BEGIN
  CREATE UNIQUE INDEX uq_ofx_linhas_titulo
    ON dbo.ofx_linhas (financial_record_id)
    WHERE financial_record_id IS NOT NULL;
END;

-- ----------------------------------------------------------------------------
-- 3. OMS: remover uma parada e readicionar o mesmo pedido à rota falhava
--    para sempre, porque o UNIQUE da 010 não ignora soft-delete.
--    Recria o mesmo índice filtrado por deleted_at IS NULL.
-- ----------------------------------------------------------------------------
IF EXISTS (
  SELECT rota_id, pedido_id FROM dbo.oms_rota_paradas
  WHERE deleted_at IS NULL
  GROUP BY rota_id, pedido_id HAVING COUNT(*) > 1
)
  THROW 51004, '012: paradas ativas duplicadas na mesma rota; limpar antes do UNIQUE.', 1;

IF EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE object_id = OBJECT_ID(N'dbo.oms_rota_paradas')
    AND name = N'uq_oms_rota_paradas_rota_pedido'
    AND has_filter = 0
)
BEGIN
  DROP INDEX uq_oms_rota_paradas_rota_pedido ON dbo.oms_rota_paradas;
END;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE object_id = OBJECT_ID(N'dbo.oms_rota_paradas')
    AND name = N'uq_oms_rota_paradas_rota_pedido'
)
BEGIN
  CREATE UNIQUE INDEX uq_oms_rota_paradas_rota_pedido
    ON dbo.oms_rota_paradas (rota_id, pedido_id)
    WHERE deleted_at IS NULL;
END;

-- ----------------------------------------------------------------------------
-- 4. Saldo de estoque: um saldo ativo por empresa/produto/armazém.
--    Filtrado: saldo sem armazém ou sem empresa (legado) fica fora da
--    unicidade, porque _loadSaldo nem enxerga armazem_id NULL — travar
--    esses casos aqui quebraria fluxo existente sem decisão do Davi.
-- ----------------------------------------------------------------------------
IF EXISTS (
  SELECT company_id, product_id, armazem_id FROM dbo.saldos_estoque
  WHERE deleted_at IS NULL AND company_id IS NOT NULL AND armazem_id IS NOT NULL
  GROUP BY company_id, product_id, armazem_id HAVING COUNT(*) > 1
)
  THROW 51005, '012: saldos ativos duplicados por produto/armazem; limpar antes do UNIQUE.', 1;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE object_id = OBJECT_ID(N'dbo.saldos_estoque')
    AND name = N'uq_saldos_estoque_empresa_produto_armazem'
)
BEGIN
  CREATE UNIQUE INDEX uq_saldos_estoque_empresa_produto_armazem
    ON dbo.saldos_estoque (company_id, product_id, armazem_id)
    WHERE deleted_at IS NULL AND company_id IS NOT NULL AND armazem_id IS NOT NULL;
END;
