/**
 * Migration 001: Estrutura Inicial do Banco de Dados
 * Define as tabelas fundamentais da aplicação ERP / Taskflow.
 */

async function up(db) {
  console.log('⏩ Executando Migration 001: Initial Structure');

  // Habilita extensão para geração de UUIDs se necessário
  await db.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`);

  // 1. Tabela de Empresas / Unidades
  await db.query(`
    CREATE TABLE IF NOT EXISTS companies (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      cnpj VARCHAR(20),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 2. Tabela de Usuários
  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      password VARCHAR(255) NOT NULL,
      role VARCHAR(50) DEFAULT 'USER',
      color VARCHAR(20) DEFAULT '#e11d48',
      company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 3. Tabela de Quadro / Tarefas / Pedidos (Board)
  await db.query(`
    CREATE TABLE IF NOT EXISTS board_items (
      id SERIAL PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      description TEXT,
      status VARCHAR(50) DEFAULT 'todo',
      type VARCHAR(50) DEFAULT 'task', -- 'task', 'order', 'product'
      company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE,
      assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 4. Tabela de Mensagens do Chat
  await db.query(`
    CREATE TABLE IF NOT EXISTS messages (
      id SERIAL PRIMARY KEY,
      channel VARCHAR(100) DEFAULT 'geral',
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      content TEXT,
      file TEXT,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

async function down(db) {
  console.log('⏪ Revertendo Migration 001: Initial Structure');

  // Remove as tabelas na ordem inversa de dependência (chaves estrangeiras)
  await db.query(`DROP TABLE IF EXISTS messages CASCADE;`);
  await db.query(`DROP TABLE IF EXISTS board_items CASCADE;`);
  await db.query(`DROP TABLE IF EXISTS users CASCADE;`);
  await db.query(`DROP TABLE IF EXISTS companies CASCADE;`);
}

module.exports = {
  id: '001_initial_structure',
  up,
  down,
};
