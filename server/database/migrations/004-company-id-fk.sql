-- ============================================================
-- Migration 004: Add company_id FK to all multi-tenant tables
-- ============================================================
-- Data: 2026-09-21
-- Description:
-- - Add NOT NULL FK company_id a todas as tabelas multi-tenant
-- - Criar indices para performance
-- - Garante isolamento seguro entre tenants

-- NOTA: Este script assume que company_id já existe como coluna em todas as tabelas
-- Se alguma tabela não tiver company_id, executar:
-- ALTER TABLE [table_name] ADD company_id INT NULL;
-- antes de adicionar a FK.

BEGIN TRANSACTION;

-- 1. Users
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_users_company')
BEGIN
  ALTER TABLE [users] ADD CONSTRAINT FK_users_company
    FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
  CREATE INDEX idx_users_company ON [users](company_id);
  PRINT 'FK_users_company created';
END;

-- 2. Tasks (Board)
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_tasks_company')
BEGIN
  ALTER TABLE [tasks] ADD CONSTRAINT FK_tasks_company
    FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
  CREATE INDEX idx_tasks_company ON [tasks](company_id);
  PRINT 'FK_tasks_company created';
END;

-- 3. Products
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_products_company')
BEGIN
  ALTER TABLE [products] ADD CONSTRAINT FK_products_company
    FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
  CREATE INDEX idx_products_company ON [products](company_id);
  PRINT 'FK_products_company created';
END;

-- 4. Messages (Chat)
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_messages_company')
BEGIN
  ALTER TABLE [messages] ADD CONSTRAINT FK_messages_company
    FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
  CREATE INDEX idx_messages_company ON [messages](company_id);
  PRINT 'FK_messages_company created';
END;

-- 5. Financial Records
IF OBJECT_ID('financial_records', 'U') IS NOT NULL
BEGIN
  IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_financial_records_company')
  BEGIN
    ALTER TABLE [financial_records] ADD CONSTRAINT FK_financial_records_company
      FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
    CREATE INDEX idx_financial_records_company ON [financial_records](company_id);
    PRINT 'FK_financial_records_company created';
  END;
END;

-- 6. Customers
IF OBJECT_ID('customers', 'U') IS NOT NULL
BEGIN
  IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_customers_company')
  BEGIN
    ALTER TABLE [customers] ADD CONSTRAINT FK_customers_company
      FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
    CREATE INDEX idx_customers_company ON [customers](company_id);
    PRINT 'FK_customers_company created';
  END;
END;

-- 7. Sellers
IF OBJECT_ID('sellers', 'U') IS NOT NULL
BEGIN
  IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_sellers_company')
  BEGIN
    ALTER TABLE [sellers] ADD CONSTRAINT FK_sellers_company
      FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE;
    CREATE INDEX idx_sellers_company ON [sellers](company_id);
    PRINT 'FK_sellers_company created';
  END;
END;

-- 8. Composite Indices para queries comuns
CREATE INDEX idx_products_company_active 
  ON [products](company_id, status) 
  WHERE deleted_at IS NULL;

CREATE INDEX idx_tasks_company_status 
  ON [tasks](company_id, status) 
  WHERE deleted_at IS NULL;

CREATE INDEX idx_users_company_active 
  ON [users](company_id, is_active) 
  WHERE deleted_at IS NULL;

COMMIT TRANSACTION;

PRINT 'Migration 004 completed successfully';
