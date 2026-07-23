const { Pool } = require('pg');

// O Render lê automaticamente a variável DATABASE_URL.
const connectionString = process.env.DATABASE_URL;

const pool = new Pool({
  connectionString,
  ssl: {
    rejectUnauthorized: false // Obrigatório para conexões seguras no ambiente do Render/Nuvem
  }
});

// Interface moderna e limpa para o banco de dados baseada em Promises (async/await)
const db = {
  // Método padrão utilizado para executar queries em todo o sistema
  query: (text, params) => pool.query(text, params),
  
  // Executa queries simples de criação de tabelas na inicialização
  exec: async (sql) => {
    try {
      await pool.query(sql);
    } catch (err) {
      console.error('❌ Erro ao executar query de estrutura:', err);
      throw err;
    }
  }
};

// Aplica migrações/correções automáticas para bancos que já existem
const applyMigrations = async () => {
  try {
    // 1. Garante que a tabela 'users' tenha as colunas necessárias se já existir
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS color VARCHAR(50) DEFAULT '#6366f1';`);
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT FALSE;`);
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_suspended BOOLEAN DEFAULT FALSE;`);
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS limit_date VARCHAR(50) DEFAULT '2999-12-31';`);
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;`);
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(50) DEFAULT 'VENDEDOR';`);

    // 2. Garante que a tabela 'tasks' tenha a coluna 'priority' se já existir
    await db.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS priority VARCHAR(50) DEFAULT 'normal';`);

    // 3. Garante que a tabela 'products' tenha todas as colunas necessárias caso tenha sido criada em versão anterior
    await db.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '';`);
    await db.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS cascas INTEGER DEFAULT 1;`);
    await db.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS image_url TEXT;`);
    await db.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;`);
    await db.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;`);

    console.log('✓ Migrações de segurança, usuários e produtos aplicadas com sucesso.');
  } catch (err) {
    console.log('ℹ️ Tabelas ainda não inicializadas. Serão criadas pelo initDb().');
  }
};

// Inicialização síncrona das tabelas no formato PostgreSQL nativo
const initDb = async () => {
  try {
    // 1. Tabela de Usuários
    await db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        color VARCHAR(50) DEFAULT '#6366f1',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        is_admin BOOLEAN DEFAULT FALSE,
        is_suspended BOOLEAN DEFAULT FALSE,
        limit_date DATE DEFAULT '2999-12-31',
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Aplica as migrações logo após garantir que a tabela base exista
    await applyMigrations();

    // 2. Tabela de Painéis (Boards)
    await db.exec(`
      CREATE TABLE IF NOT EXISTS boards (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 3. Tabela de Colunas do Kanban
    await db.exec(`
      CREATE TABLE IF NOT EXISTS columns (
        id SERIAL PRIMARY KEY,
        board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        position INTEGER NOT NULL
      );
    `);

    // 4. Tabela de Tarefas/Pedidos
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

    // 4.1 Tabela de Sub-tarefas (Checklist)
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

    // 4.2 Tabela de Histórico/Atividades da Tarefa
    await db.exec(`
      CREATE TABLE IF NOT EXISTS task_activities (
        id SERIAL PRIMARY KEY,
        task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        action_text TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 5. Tabela de Documentos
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

    // 6. Tabela de Mensagens do Chat
    await db.exec(`
      CREATE TABLE IF NOT EXISTS messages (
        id SERIAL PRIMARY KEY,
        channel VARCHAR(100) NOT NULL DEFAULT 'geral',
        user_id INTEGER NOT NULL REFERENCES users(id),
        content TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 7. Tabela de Produtos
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

    // Seed Inicial de Colunas se o painel estiver vazio
    const boardCheck = await pool.query('SELECT COUNT(*) FROM boards');
    if (parseInt(boardCheck.rows[0].count) === 0) {
      const boardRes = await pool.query("INSERT INTO boards (name) VALUES ('RED''ELICIAS 2027') RETURNING id");
      const boardId = boardRes.rows[0].id;

      const cols = ['PENDENTE', 'EM PRODUÇÃO', 'FINALIZADO', 'EMBALANDO', 'SEPARADO', 'ENTREGA', 'CONCLUÍDO'];
      for (let i = 0; i < cols.length; i++) {
        await pool.query('INSERT INTO columns (board_id, name, position) VALUES ($1, $2, $3)', [boardId, cols[i], i]);
      }
      console.log('⚡ Banco de dados inicializado com colunas padrões com sucesso!');
    }

  } catch (err) {
    console.error('❌ Erro crítico durante a inicialização do banco de dados:', err);
  }
};

initDb();

module.exports = db;
