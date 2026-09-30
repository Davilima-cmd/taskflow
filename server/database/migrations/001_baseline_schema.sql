-- ============================================================
-- 001_baseline_schema.sql — BASELINE (gerado de server/db.js)
--
-- Representa o schema completo que o boot anterior (initDb)
-- criava de forma imperativa. Tudo idempotente: pode ser
-- aplicado em banco vazio E em banco existente sem erro.
-- Banco oficial: SQL Server (T-SQL) via driver `mssql`.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Tabelas (criação apenas se não existir)
-- ------------------------------------------------------------

IF OBJECT_ID(N'dbo.companies', N'U') IS NULL
BEGIN
  CREATE TABLE companies (
          id INT IDENTITY(1,1) PRIMARY KEY,
          trade_name VARCHAR(255) NOT NULL,
          legal_name VARCHAR(255) NOT NULL,
          cnpj VARCHAR(20) NOT NULL,
          email VARCHAR(255) NOT NULL,
          phone VARCHAR(20) NULL,
          whatsapp VARCHAR(20) NULL,
          state_registration VARCHAR(50) NULL,
          municipal_registration VARCHAR(50) NULL,
          zip_code VARCHAR(8) NULL,
          street VARCHAR(255) NULL,
          number VARCHAR(20) NULL,
          district VARCHAR(100) NULL,
          city VARCHAR(100) NULL,
          state VARCHAR(2) NULL,
          country VARCHAR(50) DEFAULT 'Brasil',
          logo_url NVARCHAR(MAX) NULL,
          primary_color VARCHAR(7) NULL,
          secondary_color VARCHAR(7) NULL,
          [plan] VARCHAR(50) NOT NULL DEFAULT 'FREE',
          status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
          created_at DATETIME DEFAULT GETDATE(),
          updated_at DATETIME DEFAULT GETDATE(),
          deleted_at DATETIME NULL
        )
END;

IF OBJECT_ID(N'dbo.users', N'U') IS NULL
BEGIN
  CREATE TABLE users (
          id INT IDENTITY(1,1) PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          email VARCHAR(255) NOT NULL UNIQUE,
          password NVARCHAR(255) NULL,
          password_hash NVARCHAR(255) NULL,
          color VARCHAR(50) DEFAULT '#6366f1',
          role VARCHAR(50) DEFAULT 'VENDEDOR',
          is_admin BIT DEFAULT 0,
          is_suspended BIT DEFAULT 0,
          limit_date VARCHAR(50) DEFAULT '2999-12-31',
          company_id INT NULL,
          avatar_url NVARCHAR(MAX) NULL,
          phone VARCHAR(20) NULL,
          is_active BIT DEFAULT 1,
          email_verified BIT DEFAULT 0,
          created_at DATETIME DEFAULT GETDATE(),
          updated_at DATETIME DEFAULT GETDATE(),
          deleted_at DATETIME NULL
        )
END;

IF OBJECT_ID(N'dbo.boards', N'U') IS NULL
BEGIN
  CREATE TABLE boards (
          id INT IDENTITY(1,1) PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          company_id INT NULL,
          created_at DATETIME DEFAULT GETDATE()
        )
END;

IF OBJECT_ID(N'dbo.columns', N'U') IS NULL
BEGIN
  CREATE TABLE [columns] (
          id INT IDENTITY(1,1) PRIMARY KEY,
          board_id INT NOT NULL,
          name VARCHAR(255) NOT NULL,
          position INT NOT NULL,
          company_id INT NULL,
          CONSTRAINT FK_columns_board FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE CASCADE
        )
END;

IF OBJECT_ID(N'dbo.products', N'U') IS NULL
BEGIN
  CREATE TABLE products (
          id INT IDENTITY(1,1) PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          description NVARCHAR(MAX) DEFAULT '',
          price DECIMAL(10, 2) NOT NULL DEFAULT 0,
          category VARCHAR(100) NULL,
          cascas INT DEFAULT 1,
          image_url NVARCHAR(MAX) NULL,
          company_id INT NULL,
          created_at DATETIME DEFAULT GETDATE(),
          updated_at DATETIME DEFAULT GETDATE(),
          deleted_at DATETIME NULL
        )
END;

IF OBJECT_ID(N'dbo.tasks', N'U') IS NULL
BEGIN
  CREATE TABLE tasks (
          id INT IDENTITY(1,1) PRIMARY KEY,
          board_id INT NOT NULL,
          column_id INT NOT NULL,
          title VARCHAR(255) NOT NULL,
          description NVARCHAR(MAX) DEFAULT '',
          priority VARCHAR(50) DEFAULT 'normal',
          due_date VARCHAR(100) NULL,
          assignee_id INT NULL,
          position INT NOT NULL,
          created_at DATETIME DEFAULT GETDATE(),
          updated_at DATETIME DEFAULT GETDATE(),
          deleted_at DATETIME NULL,
          company_id INT NULL,
          product_id INT NULL,
          cliente VARCHAR(255) DEFAULT '',
          sabor VARCHAR(255) DEFAULT 'Outro',
          tamanho VARCHAR(100) DEFAULT '',
          tipo_casca VARCHAR(100) DEFAULT 'Preto',
          qtd_casca INT DEFAULT 1,
          quantidade INT DEFAULT 1,
          valor_unitario DECIMAL(10, 2) DEFAULT 0,
          valor_total DECIMAL(10, 2) DEFAULT 0,
          status_pagamento VARCHAR(100) DEFAULT 'Pendente',
          forma_pagamento VARCHAR(100) DEFAULT '',
          vendedor VARCHAR(255) DEFAULT '',
          customer_id INT NULL,
          seller_id INT NULL,
          source VARCHAR(50) DEFAULT 'interno',
          paid_at DATETIME NULL,
          CONSTRAINT FK_tasks_board FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE CASCADE,
          CONSTRAINT FK_tasks_column FOREIGN KEY (column_id) REFERENCES [columns](id)
        )
END;

IF OBJECT_ID(N'dbo.subtasks', N'U') IS NULL
BEGIN
  CREATE TABLE subtasks (
          id INT IDENTITY(1,1) PRIMARY KEY,
          task_id INT NOT NULL,
          title VARCHAR(255) NOT NULL,
          is_completed BIT DEFAULT 0,
          position INT NOT NULL,
          created_at DATETIME DEFAULT GETDATE(),
          CONSTRAINT FK_subtasks_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
        )
END;

IF OBJECT_ID(N'dbo.task_activities', N'U') IS NULL
BEGIN
  CREATE TABLE task_activities (
          id INT IDENTITY(1,1) PRIMARY KEY,
          task_id INT NOT NULL,
          user_id INT NULL,
          action_text NVARCHAR(MAX) NOT NULL,
          created_at DATETIME DEFAULT GETDATE(),
          CONSTRAINT FK_task_activities_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
        )
END;

IF OBJECT_ID(N'dbo.messages', N'U') IS NULL
BEGIN
  CREATE TABLE messages (
          id INT IDENTITY(1,1) PRIMARY KEY,
          channel VARCHAR(100) NOT NULL DEFAULT 'geral',
          user_id INT NOT NULL,
          company_id INT NULL,
          content NVARCHAR(MAX) NOT NULL,
          created_at DATETIME DEFAULT GETDATE()
        )
END;

IF OBJECT_ID(N'dbo.financial_records', N'U') IS NULL
BEGIN
  CREATE TABLE financial_records (
          id INT IDENTITY(1,1) PRIMARY KEY,
          type VARCHAR(50) NOT NULL,
          amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
          status VARCHAR(50) NULL,
          description NVARCHAR(MAX) NULL,
          payment_method VARCHAR(100) NULL,
          task_id INT NULL,
          due_date DATETIME NULL,
          category VARCHAR(100) NULL,
          reference_type VARCHAR(50) NULL,
          reference_id INT NULL,
          paid_at DATETIME NULL,
          company_id INT NULL,
          created_at DATETIME DEFAULT GETDATE(),
          updated_at DATETIME DEFAULT GETDATE(),
          deleted_at DATETIME NULL
        )
END;

IF OBJECT_ID(N'dbo.compras', N'U') IS NULL
BEGIN
  CREATE TABLE compras (
          id INT IDENTITY(1,1) PRIMARY KEY,
          company_id INT NULL,
          fornecedor_id INT NULL,
          numero VARCHAR(100) NULL,
          valor_total DECIMAL(18, 2) DEFAULT 0,
          status VARCHAR(50) DEFAULT 'PENDENTE',
          data_pedido DATETIME NULL,
          data_recebimento DATETIME NULL,
          observacoes NVARCHAR(MAX) NULL,
          created_at DATETIME DEFAULT GETDATE(),
          updated_at DATETIME DEFAULT GETDATE(),
          deleted_at DATETIME NULL
        )
END;

IF OBJECT_ID(N'dbo.categories', N'U') IS NULL
BEGIN
  CREATE TABLE categories (
          id INT IDENTITY(1,1) PRIMARY KEY,
          name VARCHAR(100) NOT NULL,
          company_id INT NULL,
          created_at DATETIME DEFAULT GETDATE()
        )
END;

IF OBJECT_ID(N'dbo.grupos_cliente', N'U') IS NULL
BEGIN
  CREATE TABLE grupos_cliente (
          id INT IDENTITY(1,1) PRIMARY KEY,
          tenant_id INT NULL,
          company_id INT NULL,
          nome VARCHAR(255) NOT NULL,
          descricao NVARCHAR(MAX) NULL,
          status VARCHAR(50) DEFAULT 'ativo',
          created_at DATETIME DEFAULT GETDATE(),
          updated_at DATETIME DEFAULT GETDATE(),
          deleted_at DATETIME NULL
        )
END;

IF OBJECT_ID(N'dbo.grupos_fornecedor', N'U') IS NULL
BEGIN
  CREATE TABLE grupos_fornecedor (
          id INT IDENTITY(1,1) PRIMARY KEY,
          tenant_id INT NULL,
          company_id INT NULL,
          nome VARCHAR(255) NOT NULL,
          descricao NVARCHAR(MAX) NULL,
          status VARCHAR(50) DEFAULT 'ativo',
          created_at DATETIME DEFAULT GETDATE(),
          updated_at DATETIME DEFAULT GETDATE(),
          deleted_at DATETIME NULL
        )
END;

IF OBJECT_ID(N'dbo.grupos_colaborador', N'U') IS NULL
BEGIN
  CREATE TABLE grupos_colaborador (
          id INT IDENTITY(1,1) PRIMARY KEY,
          tenant_id INT NULL,
          company_id INT NULL,
          nome VARCHAR(255) NOT NULL,
          descricao NVARCHAR(MAX) NULL,
          status VARCHAR(50) DEFAULT 'ativo',
          created_at DATETIME DEFAULT GETDATE(),
          updated_at DATETIME DEFAULT GETDATE(),
          deleted_at DATETIME NULL
        )
END;

IF OBJECT_ID(N'dbo.clientes', N'U') IS NULL
BEGIN
  CREATE TABLE clientes (
          id INT IDENTITY(1,1) PRIMARY KEY,
          tenant_id INT NULL,
          company_id INT NULL,
          codigo VARCHAR(50) NULL,
          grupo_cliente_id INT NULL,
          nome VARCHAR(255) NOT NULL,
          email VARCHAR(255) NULL,
          telefone VARCHAR(50) NULL,
          documento VARCHAR(50) NULL,
          endereco NVARCHAR(MAX) NULL,
          observacoes NVARCHAR(MAX) NULL,
          status VARCHAR(50) DEFAULT 'ativo',
          created_at DATETIME DEFAULT GETDATE(),
          updated_at DATETIME DEFAULT GETDATE(),
          deleted_at DATETIME NULL
        )
END;

IF OBJECT_ID(N'dbo.fornecedores', N'U') IS NULL
BEGIN
  CREATE TABLE fornecedores (
          id INT IDENTITY(1,1) PRIMARY KEY,
          tenant_id INT NULL,
          company_id INT NULL,
          codigo VARCHAR(50) NULL,
          grupo_fornecedor_id INT NULL,
          nome VARCHAR(255) NOT NULL,
          email VARCHAR(255) NULL,
          telefone VARCHAR(50) NULL,
          documento VARCHAR(50) NULL,
          endereco NVARCHAR(MAX) NULL,
          observacoes NVARCHAR(MAX) NULL,
          status VARCHAR(50) DEFAULT 'ativo',
          created_at DATETIME DEFAULT GETDATE(),
          updated_at DATETIME DEFAULT GETDATE(),
          deleted_at DATETIME NULL
        )
END;

IF OBJECT_ID(N'dbo.colaboradores', N'U') IS NULL
BEGIN
  CREATE TABLE colaboradores (
          id INT IDENTITY(1,1) PRIMARY KEY,
          tenant_id INT NULL,
          company_id INT NULL,
          codigo VARCHAR(50) NULL,
          grupo_colaborador_id INT NULL,
          nome VARCHAR(255) NOT NULL,
          cargo VARCHAR(255) NULL,
          email VARCHAR(255) NULL,
          telefone VARCHAR(50) NULL,
          usuario_id INT NULL,
          status VARCHAR(50) DEFAULT 'ativo',
          created_at DATETIME DEFAULT GETDATE(),
          updated_at DATETIME DEFAULT GETDATE(),
          deleted_at DATETIME NULL
        )
END;

IF OBJECT_ID(N'dbo.armazens', N'U') IS NULL
BEGIN
  CREATE TABLE armazens (
          id INT IDENTITY(1,1) PRIMARY KEY,
          company_id INT NULL,
          nome VARCHAR(255) NOT NULL,
          endereco NVARCHAR(MAX) NULL,
          observacoes NVARCHAR(MAX) NULL,
          status VARCHAR(50) DEFAULT 'ativo',
          created_at DATETIME DEFAULT GETDATE(),
          updated_at DATETIME DEFAULT GETDATE(),
          deleted_at DATETIME NULL
        )
END;

IF OBJECT_ID(N'dbo.saldos_estoque', N'U') IS NULL
BEGIN
  CREATE TABLE saldos_estoque (
          id INT IDENTITY(1,1) PRIMARY KEY,
          company_id INT NULL,
          product_id INT NOT NULL,
          quantity DECIMAL(18, 2) DEFAULT 0,
          reserved_quantity DECIMAL(18, 2) DEFAULT 0,
          available_quantity DECIMAL(18, 2) DEFAULT 0,
          min_stock DECIMAL(18, 2) DEFAULT 0,
          created_at DATETIME DEFAULT GETDATE(),
          updated_at DATETIME DEFAULT GETDATE(),
          deleted_at DATETIME NULL,
          CONSTRAINT FK_saldos_estoque_product FOREIGN KEY (product_id) REFERENCES products(id)
        )
END;

IF OBJECT_ID(N'dbo.movimentos_estoque', N'U') IS NULL
BEGIN
  CREATE TABLE movimentos_estoque (
          id INT IDENTITY(1,1) PRIMARY KEY,
          company_id INT NULL,
          product_id INT NOT NULL,
          armazem_id INT NULL,
          tipo VARCHAR(50) DEFAULT 'entrada',
          quantidade DECIMAL(18, 2) DEFAULT 0,
          custo_unitario DECIMAL(18, 2) DEFAULT 0,
          origem_tipo VARCHAR(50) DEFAULT 'manual',
          origem_id INT NULL,
          documento_id INT NULL,
          data DATETIME DEFAULT GETDATE(),
          created_at DATETIME DEFAULT GETDATE(),
          CONSTRAINT FK_movimentos_estoque_product FOREIGN KEY (product_id) REFERENCES products(id)
        )
END;

IF OBJECT_ID(N'dbo.customers', N'U') IS NULL
BEGIN
  CREATE TABLE customers (
          id INT IDENTITY(1,1) PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          phone VARCHAR(30) NULL,
          email VARCHAR(255) NULL,
          notes NVARCHAR(MAX) NULL,
          company_id INT NULL,
          created_at DATETIME DEFAULT GETDATE(),
          updated_at DATETIME DEFAULT GETDATE(),
          deleted_at DATETIME NULL
        )
END;

IF OBJECT_ID(N'dbo.sellers', N'U') IS NULL
BEGIN
  CREATE TABLE sellers (
          id INT IDENTITY(1,1) PRIMARY KEY,
          user_id INT NULL,
          name VARCHAR(255) NOT NULL,
          phone VARCHAR(30) NULL,
          email VARCHAR(255) NULL,
          commission_rate DECIMAL(5, 2) DEFAULT 0,
          is_active BIT DEFAULT 1,
          company_id INT NULL,
          created_at DATETIME DEFAULT GETDATE(),
          updated_at DATETIME DEFAULT GETDATE(),
          deleted_at DATETIME NULL
        )
END;

IF OBJECT_ID(N'dbo.order_items', N'U') IS NULL
BEGIN
  CREATE TABLE order_items (
          id INT IDENTITY(1,1) PRIMARY KEY,
          task_id INT NOT NULL,
          product_id INT NULL,
          product_name VARCHAR(255) NOT NULL,
          quantity INT NOT NULL DEFAULT 1,
          price DECIMAL(10, 2) NOT NULL DEFAULT 0,
          subtotal DECIMAL(10, 2) NOT NULL DEFAULT 0,
          company_id INT NULL,
          created_at DATETIME DEFAULT GETDATE(),
          CONSTRAINT FK_order_items_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
        )
END;

IF OBJECT_ID(N'dbo.payment_receipts', N'U') IS NULL
BEGIN
  CREATE TABLE payment_receipts (
          id INT IDENTITY(1,1) PRIMARY KEY,
          order_id INT NOT NULL,
          customer_name VARCHAR(255) NULL,
          image_url NVARCHAR(MAX) NULL,
          status VARCHAR(50) DEFAULT 'PENDENTE',
          validated_by INT NULL,
          validated_at DATETIME NULL,
          company_id INT NULL,
          created_at DATETIME DEFAULT GETDATE(),
          updated_at DATETIME DEFAULT GETDATE(),
          CONSTRAINT FK_payment_receipts_order FOREIGN KEY (order_id) REFERENCES tasks(id) ON DELETE CASCADE
        )
END;

IF OBJECT_ID(N'dbo.settings', N'U') IS NULL
BEGIN
  CREATE TABLE settings (
          id INT IDENTITY(1,1) PRIMARY KEY,
          [key] VARCHAR(100) NOT NULL,
          [value] NVARCHAR(MAX) NULL,
          company_id INT NULL,
          updated_at DATETIME DEFAULT GETDATE()
        )
END;

IF OBJECT_ID(N'dbo.grupos', N'U') IS NULL
BEGIN
  CREATE TABLE grupos (
          id INT IDENTITY(1,1) PRIMARY KEY,
          tipo VARCHAR(50) NOT NULL,
          nome VARCHAR(255) NOT NULL,
          company_id INT NOT NULL,
          created_at DATETIME DEFAULT GETDATE(),
          updated_at DATETIME DEFAULT GETDATE(),
          deleted_at DATETIME NULL,
          CONSTRAINT FK_grupos_company FOREIGN KEY (company_id) REFERENCES companies(id)
        )
END;

IF OBJECT_ID(N'dbo.grupo_fornecedor', N'U') IS NULL
BEGIN
  CREATE TABLE grupo_fornecedor (
          id INT IDENTITY(1,1) PRIMARY KEY,
          grupo_id INT NOT NULL,
          cnpj VARCHAR(20) NULL,
          contato_principal VARCHAR(255) NULL,
          categoria VARCHAR(100) NULL,
          created_at DATETIME DEFAULT GETDATE(),
          updated_at DATETIME DEFAULT GETDATE(),
          CONSTRAINT FK_grupo_fornecedor_grupo FOREIGN KEY (grupo_id) REFERENCES grupos(id) ON DELETE CASCADE
        )
END;

IF OBJECT_ID(N'dbo.audit_logs', N'U') IS NULL
BEGIN
  CREATE TABLE audit_logs (
          id BIGINT IDENTITY(1,1) PRIMARY KEY,
          company_id INT NULL,
          user_id INT NULL,
          user_name VARCHAR(255) NULL,
          action VARCHAR(50) NOT NULL,
          entity VARCHAR(120) NOT NULL,
          entity_id VARCHAR(100) NULL,
          module VARCHAR(60) NULL,
          old_values NVARCHAR(MAX) NULL,
          new_values NVARCHAR(MAX) NULL,
          ip VARCHAR(64) NULL,
          user_agent NVARCHAR(400) NULL,
          correlation_id VARCHAR(64) NULL,
          created_at DATETIME DEFAULT GETDATE()
        )
END;

IF OBJECT_ID(N'dbo.notification_ack', N'U') IS NULL
BEGIN
  CREATE TABLE notification_ack (
          id INT IDENTITY(1,1) PRIMARY KEY,
          company_id INT NOT NULL,
          user_id INT NOT NULL,
          notification_key VARCHAR(200) NOT NULL,
          read_at DATETIME DEFAULT GETDATE()
        )
END;

-- ------------------------------------------------------------
-- 2. Colunas adicionadas em bases existentes (legado do boot)
-- ------------------------------------------------------------

IF COL_LENGTH(N'users', N'color') IS NULL
BEGIN
  ALTER TABLE [users] ADD color VARCHAR(50) DEFAULT '#6366f1';
END;

IF COL_LENGTH(N'users', N'is_admin') IS NULL
BEGIN
  ALTER TABLE [users] ADD is_admin BIT DEFAULT 0;
END;

IF COL_LENGTH(N'users', N'is_suspended') IS NULL
BEGIN
  ALTER TABLE [users] ADD is_suspended BIT DEFAULT 0;
END;

IF COL_LENGTH(N'users', N'limit_date') IS NULL
BEGIN
  ALTER TABLE [users] ADD limit_date VARCHAR(50) DEFAULT '2999-12-31';
END;

IF COL_LENGTH(N'users', N'updated_at') IS NULL
BEGIN
  ALTER TABLE [users] ADD updated_at DATETIME DEFAULT GETDATE();
END;

IF COL_LENGTH(N'users', N'role') IS NULL
BEGIN
  ALTER TABLE [users] ADD role VARCHAR(50) DEFAULT 'VENDEDOR';
END;

IF COL_LENGTH(N'users', N'password') IS NULL
BEGIN
  ALTER TABLE [users] ADD password NVARCHAR(255) NULL;
END;

IF COL_LENGTH(N'users', N'password_hash') IS NULL
BEGIN
  ALTER TABLE [users] ADD password_hash NVARCHAR(255) NULL;
END;

IF COL_LENGTH(N'users', N'company_id') IS NULL
BEGIN
  ALTER TABLE [users] ADD company_id INT NULL;
END;

IF COL_LENGTH(N'users', N'avatar_url') IS NULL
BEGIN
  ALTER TABLE [users] ADD avatar_url NVARCHAR(MAX) NULL;
END;

IF COL_LENGTH(N'users', N'phone') IS NULL
BEGIN
  ALTER TABLE [users] ADD phone VARCHAR(20) NULL;
END;

IF COL_LENGTH(N'users', N'is_active') IS NULL
BEGIN
  ALTER TABLE [users] ADD is_active BIT DEFAULT 1;
END;

IF COL_LENGTH(N'users', N'email_verified') IS NULL
BEGIN
  ALTER TABLE [users] ADD email_verified BIT DEFAULT 0;
END;

IF COL_LENGTH(N'users', N'deleted_at') IS NULL
BEGIN
  ALTER TABLE [users] ADD deleted_at DATETIME NULL;
END;

IF COL_LENGTH(N'tasks', N'priority') IS NULL
BEGIN
  ALTER TABLE [tasks] ADD priority VARCHAR(50) DEFAULT 'normal';
END;

IF COL_LENGTH(N'tasks', N'deleted_at') IS NULL
BEGIN
  ALTER TABLE [tasks] ADD deleted_at DATETIME NULL;
END;

IF COL_LENGTH(N'tasks', N'company_id') IS NULL
BEGIN
  ALTER TABLE [tasks] ADD company_id INT NULL;
END;

IF COL_LENGTH(N'tasks', N'product_id') IS NULL
BEGIN
  ALTER TABLE [tasks] ADD product_id INT NULL;
END;

IF COL_LENGTH(N'tasks', N'updated_at') IS NULL
BEGIN
  ALTER TABLE [tasks] ADD updated_at DATETIME DEFAULT GETDATE();
END;

IF COL_LENGTH(N'products', N'description') IS NULL
BEGIN
  ALTER TABLE [products] ADD description NVARCHAR(MAX) DEFAULT '';
END;

IF COL_LENGTH(N'products', N'cascas') IS NULL
BEGIN
  ALTER TABLE [products] ADD cascas INT DEFAULT 1;
END;

IF COL_LENGTH(N'products', N'image_url') IS NULL
BEGIN
  ALTER TABLE [products] ADD image_url NVARCHAR(MAX) NULL;
END;

IF COL_LENGTH(N'products', N'created_at') IS NULL
BEGIN
  ALTER TABLE [products] ADD created_at DATETIME DEFAULT GETDATE();
END;

IF COL_LENGTH(N'products', N'updated_at') IS NULL
BEGIN
  ALTER TABLE [products] ADD updated_at DATETIME DEFAULT GETDATE();
END;

IF COL_LENGTH(N'products', N'deleted_at') IS NULL
BEGIN
  ALTER TABLE [products] ADD deleted_at DATETIME NULL;
END;

IF COL_LENGTH(N'products', N'company_id') IS NULL
BEGIN
  ALTER TABLE [products] ADD company_id INT NULL;
END;

IF COL_LENGTH(N'products', N'category') IS NULL
BEGIN
  ALTER TABLE [products] ADD category VARCHAR(100) NULL;
END;

IF COL_LENGTH(N'products', N'sku') IS NULL
BEGIN
  ALTER TABLE [products] ADD sku VARCHAR(100) NULL;
END;

IF COL_LENGTH(N'products', N'unidade') IS NULL
BEGIN
  ALTER TABLE [products] ADD unidade VARCHAR(20) DEFAULT 'UN';
END;

IF COL_LENGTH(N'products', N'preco_custo') IS NULL
BEGIN
  ALTER TABLE [products] ADD preco_custo DECIMAL(18, 2) DEFAULT 0;
END;

IF COL_LENGTH(N'products', N'preco_venda') IS NULL
BEGIN
  ALTER TABLE [products] ADD preco_venda DECIMAL(18, 2) DEFAULT 0;
END;

IF COL_LENGTH(N'products', N'estoque_minimo') IS NULL
BEGIN
  ALTER TABLE [products] ADD estoque_minimo DECIMAL(18, 2) DEFAULT 0;
END;

IF COL_LENGTH(N'products', N'status') IS NULL
BEGIN
  ALTER TABLE [products] ADD status VARCHAR(50) DEFAULT 'ativo';
END;

IF COL_LENGTH(N'products', N'observacoes') IS NULL
BEGIN
  ALTER TABLE [products] ADD observacoes NVARCHAR(MAX) NULL;
END;

IF COL_LENGTH(N'products', N'tenant_id') IS NULL
BEGIN
  ALTER TABLE [products] ADD tenant_id INT NULL;
END;

IF COL_LENGTH(N'products', N'grupo_produto_id') IS NULL
BEGIN
  ALTER TABLE [products] ADD grupo_produto_id INT NULL;
END;

IF COL_LENGTH(N'columns', N'company_id') IS NULL
BEGIN
  ALTER TABLE [columns] ADD company_id INT NULL;
END;

IF COL_LENGTH(N'tasks', N'customer_id') IS NULL
BEGIN
  ALTER TABLE [tasks] ADD customer_id INT NULL;
END;

IF COL_LENGTH(N'tasks', N'seller_id') IS NULL
BEGIN
  ALTER TABLE [tasks] ADD seller_id INT NULL;
END;

IF COL_LENGTH(N'tasks', N'source') IS NULL
BEGIN
  ALTER TABLE [tasks] ADD source VARCHAR(50) DEFAULT 'interno';
END;

IF COL_LENGTH(N'tasks', N'paid_at') IS NULL
BEGIN
  ALTER TABLE [tasks] ADD paid_at DATETIME NULL;
END;

IF COL_LENGTH(N'financial_records', N'category') IS NULL
BEGIN
  ALTER TABLE [financial_records] ADD category VARCHAR(100) NULL;
END;

IF COL_LENGTH(N'financial_records', N'reference_type') IS NULL
BEGIN
  ALTER TABLE [financial_records] ADD reference_type VARCHAR(50) NULL;
END;

IF COL_LENGTH(N'financial_records', N'reference_id') IS NULL
BEGIN
  ALTER TABLE [financial_records] ADD reference_id INT NULL;
END;

IF COL_LENGTH(N'financial_records', N'paid_at') IS NULL
BEGIN
  ALTER TABLE [financial_records] ADD paid_at DATETIME NULL;
END;

IF COL_LENGTH(N'financial_records', N'company_id') IS NULL
BEGIN
  ALTER TABLE [financial_records] ADD company_id INT NULL;
END;

IF COL_LENGTH(N'financial_records', N'deleted_at') IS NULL
BEGIN
  ALTER TABLE [financial_records] ADD deleted_at DATETIME NULL;
END;

IF COL_LENGTH(N'customers', N'deleted_at') IS NULL
BEGIN
  ALTER TABLE [customers] ADD deleted_at DATETIME NULL;
END;

IF COL_LENGTH(N'sellers', N'deleted_at') IS NULL
BEGIN
  ALTER TABLE [sellers] ADD deleted_at DATETIME NULL;
END;

IF COL_LENGTH(N'companies', N'deleted_at') IS NULL
BEGIN
  ALTER TABLE [companies] ADD deleted_at DATETIME NULL;
END;

IF COL_LENGTH(N'movimentos_estoque', N'quantidade_anterior') IS NULL
BEGIN
  ALTER TABLE [movimentos_estoque] ADD quantidade_anterior DECIMAL(18,2) NULL;
END;

IF COL_LENGTH(N'movimentos_estoque', N'quantidade_posterior') IS NULL
BEGIN
  ALTER TABLE [movimentos_estoque] ADD quantidade_posterior DECIMAL(18,2) NULL;
END;

IF COL_LENGTH(N'movimentos_estoque', N'reservado_anterior') IS NULL
BEGIN
  ALTER TABLE [movimentos_estoque] ADD reservado_anterior DECIMAL(18,2) NULL;
END;

IF COL_LENGTH(N'movimentos_estoque', N'reservado_posterior') IS NULL
BEGIN
  ALTER TABLE [movimentos_estoque] ADD reservado_posterior DECIMAL(18,2) NULL;
END;

IF COL_LENGTH(N'movimentos_estoque', N'usuario_id') IS NULL
BEGIN
  ALTER TABLE [movimentos_estoque] ADD usuario_id INT NULL;
END;

IF COL_LENGTH(N'movimentos_estoque', N'observacao') IS NULL
BEGIN
  ALTER TABLE [movimentos_estoque] ADD observacao NVARCHAR(MAX) NULL;
END;

IF COL_LENGTH(N'movimentos_estoque', N'armazem_destino_id') IS NULL
BEGIN
  ALTER TABLE [movimentos_estoque] ADD armazem_destino_id INT NULL;
END;

IF COL_LENGTH(N'messages', N'company_id') IS NULL
BEGIN
  ALTER TABLE [messages] ADD company_id INT NULL;
END;

-- ------------------------------------------------------------
-- 3. Índices (apenas se não existirem)
-- ------------------------------------------------------------

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'uq_grupos_nome_company_tipo')
BEGIN
  CREATE UNIQUE INDEX uq_grupos_nome_company_tipo ON grupos(nome, company_id, tipo) WHERE deleted_at IS NULL;
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_grupos_company_tipo_deleted')
BEGIN
  CREATE INDEX idx_grupos_company_tipo_deleted ON grupos(company_id, tipo, deleted_at);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_grupo_fornecedor_cnpj')
BEGIN
  CREATE INDEX idx_grupo_fornecedor_cnpj ON grupo_fornecedor(cnpj);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_audit_logs_company_created')
BEGIN
  CREATE INDEX idx_audit_logs_company_created ON audit_logs(company_id, created_at DESC);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_audit_logs_entity')
BEGIN
  CREATE INDEX idx_audit_logs_entity ON audit_logs(entity, entity_id);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'idx_audit_logs_user')
BEGIN
  CREATE INDEX idx_audit_logs_user ON audit_logs(user_id, created_at DESC);
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'uq_notification_ack')
BEGIN
  CREATE UNIQUE INDEX uq_notification_ack ON notification_ack(company_id, user_id, notification_key);
END;

-- ------------------------------------------------------------
-- 4. Correção de dados idempotente (histórico do boot)
-- ------------------------------------------------------------
UPDATE users SET role = 'ADMIN', is_admin = 1 WHERE id = 1 OR role = 'admin';

