-- ============================================================================
-- 004_aguardando_estoque.sql
-- ----------------------------------------------------------------------------
-- Flag `aguardando_estoque` em tasks: pedido criado sem saldo disponível
-- suficiente para reservar todos os itens (decisão Davi, 2026-12-09 — o
-- pedido é criado mesmo sem estoque, em vez de ser recusado).
--
-- A coluna é um BIT próprio porque o "status" do pedido hoje é expresso
-- pela coluna do kanban (column_id) + status_pagamento: nenhum dos dois
-- representa "falta estoque". O gatilho de reavaliação (entrada de estoque)
-- zera a flag quando a reserva fica completa.
--
-- Idempotente (pode rodar em banco novo ou legado):
--   * coluna aguardando_estoque em tasks -> guardada por IF COL_LENGTH IS NULL
--   * índice de leitura dos pedidos aguardando -> guardado por IF NOT EXISTS
--
-- Nunca há DROP destrutivo. Roda em transação (migrationRunner).
-- ============================================================================

IF COL_LENGTH(N'tasks', N'aguardando_estoque') IS NULL
BEGIN
  ALTER TABLE [tasks] ADD aguardando_estoque BIT NOT NULL DEFAULT 0;
END;

-- Índice de leitura dos pedidos aguardando estoque (gatilho de reavaliação).
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_tasks_company_aguardando_estoque')
BEGIN
  CREATE INDEX idx_tasks_company_aguardando_estoque
    ON tasks (company_id, aguardando_estoque, deleted_at);
END;
