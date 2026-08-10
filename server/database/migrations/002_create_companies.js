/**
 * Migration 002: Criação detalhada da tabela de empresas (companies)
 */

async function up(db) {
  const query = `
    -- Garante suporte a gen_random_uuid() em versões mais antigas do Postgres
    CREATE EXTENSION IF NOT EXISTS "pgcrypto";

    CREATE TABLE IF NOT EXISTS companies (
      id SERIAL PRIMARY KEY,
      uuid UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
      
      -- Identificação
      trade_name VARCHAR(255) NOT NULL,
      legal_name VARCHAR(255) NOT NULL,
      cnpj VARCHAR(14) NOT NULL UNIQUE,
      
      -- Contato
      email VARCHAR(255) NOT NULL UNIQUE,
      phone VARCHAR(20),
      whatsapp VARCHAR(20),
      
      -- Inscrições
      state_registration VARCHAR(50),
      municipal_registration VARCHAR(50),
      
      -- Endereço
      zip_code VARCHAR(8),
      street VARCHAR(255),
      number VARCHAR(20),
      district VARCHAR(100),
      city VARCHAR(100),
      state VARCHAR(2),
      country VARCHAR(50) DEFAULT 'Brasil',
      
      -- Personalização / Branding
      logo_url TEXT,
      primary_color VARCHAR(7),
      secondary_color VARCHAR(7),
      
      -- Contexto SaaS
      plan VARCHAR(50) NOT NULL DEFAULT 'FREE',
      status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
      
      -- Auditoria / Soft Delete
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      deleted_at TIMESTAMP WITH TIME ZONE
    );

    CREATE INDEX IF NOT EXISTS idx_companies_uuid ON companies(uuid);
    CREATE INDEX IF NOT EXISTS idx_companies_cnpj ON companies(cnpj);
    CREATE INDEX IF NOT EXISTS idx_companies_email ON companies(email);
  `;

  await db.query(query);
  console.log('⏩ Migration 002: Tabela "companies" criada com índices e campos SaaS.');
}

async function down(db) {
  const query = `DROP TABLE IF EXISTS companies CASCADE;`;
  await db.query(query);
  console.log('⏪ Migration 002: Tabela "companies" removida.');
}

module.exports = {
  id: '002_create_companies',
  up,
  down,
};
