/**
 * Migration 002: Criação da tabela de empresas (companies)
 */

async function up(db) {
  const query = `
    CREATE TABLE IF NOT EXISTS companies (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      trade_name VARCHAR(255),
      cnpj VARCHAR(18) UNIQUE,
      logo_url TEXT,
      phone VARCHAR(20),
      email VARCHAR(255),
      plan VARCHAR(50) DEFAULT 'FREE',
      status VARCHAR(20) DEFAULT 'ACTIVE',
      theme_color VARCHAR(30) DEFAULT '#f43f5e',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;
  await db.query(query);
  console.log('⏩ Migration 002: Tabela "companies" criada ou já existente.');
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
