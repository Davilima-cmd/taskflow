-- Migration 005: Integração Module - Polimórfico Grupos + Especialização Fornecedor
-- Objective: Create base polymorphic grupos table + specialized fornecedor table
-- Pattern: Base type checking + specialized child tables
-- Multi-tenant: company_id NOT NULL on all tables

-- Polimórfico base table: Suporta FORNECEDOR, CLIENTE, TRANSPORTADORA, etc.
CREATE TABLE grupos (
  id INT PRIMARY KEY IDENTITY(1,1),
  tipo VARCHAR(50) NOT NULL,  -- 'FORNECEDOR', 'CLIENTE', 'TRANSPORTADORA'
  nome VARCHAR(255) NOT NULL,
  company_id BIGINT NOT NULL,
  created_at DATETIME DEFAULT GETDATE(),
  updated_at DATETIME DEFAULT GETDATE(),
  deleted_at DATETIME NULL,
  FOREIGN KEY (company_id) REFERENCES companies(id),
  CONSTRAINT chk_grupos_tipo CHECK (tipo IN ('FORNECEDOR', 'CLIENTE', 'TRANSPORTADORA')),
  CONSTRAINT uq_grupos_nome_company_tipo UNIQUE (nome, company_id, tipo) WHERE deleted_at IS NULL
);
CREATE INDEX idx_grupos_company_deleted ON grupos(company_id, deleted_at);
CREATE INDEX idx_grupos_tipo_deleted ON grupos(tipo, deleted_at);
CREATE INDEX idx_grupos_updated ON grupos(updated_at);

-- Especialização: Fornecedor (CNPJ, Contato, Categoria)
CREATE TABLE grupo_fornecedor (
  id INT PRIMARY KEY IDENTITY(1,1),
  grupo_id INT NOT NULL UNIQUE,
  cnpj VARCHAR(20),
  contato_principal VARCHAR(255),
  categoria VARCHAR(100),  -- e.g., 'MATÉRIA-PRIMA', 'EMBALAGEM', 'SERVIÇO', 'CRÍTICO'
  created_at DATETIME DEFAULT GETDATE(),
  updated_at DATETIME DEFAULT GETDATE(),
  FOREIGN KEY (grupo_id) REFERENCES grupos(id) ON DELETE CASCADE
);
CREATE INDEX idx_grupo_fornecedor_id ON grupo_fornecedor(grupo_id);
CREATE INDEX idx_grupo_fornecedor_cnpj ON grupo_fornecedor(cnpj);

-- Índices compostos para queries comuns
CREATE INDEX idx_grupos_company_tipo_deleted ON grupos(company_id, tipo, deleted_at);
