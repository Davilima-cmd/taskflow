const { Pool, types } = require('pg');
require('dotenv').config();

// Force o retorno de NUMERIC/DECIMAL (OID 1700) e INT8 (OID 20) como números nativos JS
types.setTypeParser(1700, (val) => (val === null ? 0 : parseFloat(val)));
types.setTypeParser(20, (val) => (val === null ? 0 : parseInt(val, 10)));

// Configuração de Conexão (Suporta Supabase/Render/Nuvem via DATABASE_URL ou Local)
const connectionString = process.env.DATABASE_URL;

const poolConfig = connectionString
  ? {
      connectionString,
      ssl: { rejectUnauthorized: false } // Necessário para o Supabase e Render
    }
  : {
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 5432,
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD, // Removida senha hardcoded por segurança
      database: process.env.DB_NAME || 'taskflow',
      ssl: false
    };

const pool = new Pool(poolConfig);

const db = {
  query: (text, params) => pool.query(text, params),

  exec: async (sql) => {
    try {
      await pool.query(sql);
    } catch (err) {
      console.error('❌ Erro ao executar query de estrutura:', err);
      throw err;
    }
  },

  pool
};

const applyMigrations = async () => {
  try {
    // Migrações de Usuários
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS color VARCHAR(50) DEFAULT '#6366f1';`);
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT FALSE;`);
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_suspended BOOLEAN DEFAULT FALSE;`);
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS limit_date VARCHAR(50) DEFAULT '2999-12-31';`);
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;`);
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(50) DEFAULT 'VENDEDOR';`);

    await db.query(`UPDATE users SET role = 'ADMIN', is_admin = TRUE WHERE id = 1 OR role = 'admin';`);

    // Migrações de Tarefas
    await db.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS priority VARCHAR(50) DEFAULT 'normal';`);

    // Migrações de Produtos
    await db.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '';`);
    await db.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS cascas INTEGER DEFAULT 1;`);
    await db.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS image_url TEXT;`);
    await db.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;`);
    await db.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;`);

    console.log('✓ Migrações de segurança e produtos aplicadas.');
  } catch (err) {
    console.log('ℹ️ Nota de migração:', err.message);
  }
};

const initDb = async () => {
  try {
    await db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        color VARCHAR(50) DEFAULT '#6366f1',
        role VARCHAR(50) DEFAULT 'VENDEDOR',
        is_admin BOOLEAN DEFAULT FALSE,
        is_suspended BOOLEAN DEFAULT FALSE,
        limit_date DATE DEFAULT '2999-12-31',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await applyMigrations();

    await db.exec(`
      CREATE TABLE IF NOT EXISTS boards (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS columns (
        id SERIAL PRIMARY KEY,
        board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        position INTEGER NOT NULL
      );
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS tasks (
        id SERIAL PRIMARY KEY,
        board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
        column_id INTEGER NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        description TEXT DEFAULT '',
        priority VARCHAR(50) DEFAULT 'normal',
        due_date VARCHAR(100),
        assignee_id INTEGER REFERENCES users(id),
        position INTEGER NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        cliente VARCHAR(255) DEFAULT '',
        sabor VARCHAR(255) DEFAULT 'Outro',
        tamanho VARCHAR(100) DEFAULT '',
        tipo_casca VARCHAR(100) DEFAULT 'Preto',
        qtd_casca INTEGER DEFAULT 1,
        quantidade INTEGER DEFAULT 1,
        valor_unitario DECIMAL(10, 2) DEFAULT 0.0,
        valor_total DECIMAL(10, 2) DEFAULT 0.0,
        status_pagamento VARCHAR(100) DEFAULT 'Pendente',
        forma_pagamento VARCHAR(100) DEFAULT '',
        vendedor VARCHAR(255) DEFAULT ''
      );
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS subtasks (
        id SERIAL PRIMARY KEY,
        task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        is_completed BOOLEAN DEFAULT FALSE,
        position INTEGER NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS task_activities (
        id SERIAL PRIMARY KEY,
        task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        action_text TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS docs (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        content TEXT DEFAULT '',
        updated_by INTEGER REFERENCES users(id),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS messages (
        id SERIAL PRIMARY KEY,
        channel VARCHAR(100) NOT NULL DEFAULT 'geral',
        user_id INTEGER NOT NULL REFERENCES users(id),
        content TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS products (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        description TEXT DEFAULT '',
        price DECIMAL(10, 2) NOT NULL DEFAULT 0.0,
        cascas INTEGER DEFAULT 1,
        image_url TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS ingredients (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        unit VARCHAR(50) NOT NULL DEFAULT 'g',
        stock_quantity DECIMAL(10, 2) NOT NULL DEFAULT 0.0,
        min_stock DECIMAL(10, 2) DEFAULT 100.0,
        cost_price DECIMAL(10, 2) DEFAULT 0.0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS product_ingredients (
        id SERIAL PRIMARY KEY,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        ingredient_id INTEGER NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
        quantity DECIMAL(10, 2) NOT NULL
      );
    `);

    // Inicialização do Quadro Padrão se o banco estiver vazio
    const boardCheck = await pool.query('SELECT COUNT(*) FROM boards');
    if (parseInt(boardCheck.rows[0].count, 10) === 0) {
      const boardRes = await pool.query("INSERT INTO boards (name) VALUES ('RED''ELICIAS') RETURNING id");
      const boardId = boardRes.rows[0].id;

      const cols = ['PENDENTE', 'EM PRODUÇÃO', 'FINALIZADO', 'EMBALANDO', 'SEPARADO', 'ENTREGA', 'CONCLUÍDO'];
      
      // Otimização: Inserção em paralelo para reduzir latência de rede na nuvem
      await Promise.all(
        cols.map((colName, index) =>
          pool.query('INSERT INTO columns (board_id, name, position) VALUES ($1, $2, $3)', [boardId, colName, index])
        )
      );

      console.log('⚡ Banco de dados inicializado com sucesso!');
    }

  } catch (err) {
    console.error('❌ Erro durante a inicialização do banco de dados:', err);
  }
};

module.exports = {
  ...db,
  initDb
};
