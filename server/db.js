const { Pool } = require('pg');

// O Render vai ler automaticamente a variável DATABASE_URL que configuramos lá.
const connectionString = process.env.DATABASE_URL;

const pool = new Pool({
  connectionString,
  ssl: {
    rejectUnauthorized: false // Obrigatório para conexões seguras com o Supabase
  }
});

// Camada de compatibilidade para imitar o comportamento de execução direta do SQLite no seu servidor antigo
const db = {
  // Executa queries simples de criação de tabelas
  exec: async (sql) => {
    try {
      await pool.query(sql);
    } catch (err) {
      console.error('Erro ao executar query de estrutura:', err);
    }
  },
  // Exporta o método query padrão para o restante do seu sistema utilizar
  query: (text, params) => pool.query(text, params),
  
  // Funções compatíveis com callbacks antigos, caso seu backend use em outras partes
  get: (sql, params, callback) => {
    if (typeof params === 'function') {
      callback = params;
      params = [];
    }
    pool.query(sql, params)
      .then(res => callback(null, res.rows[0]))
      .catch(err => callback(err, null));
  },
  run: (sql, params, callback) => {
    if (typeof params === 'function') {
      callback = params;
      params = [];
    }
    pool.query(sql, params)
      .then(res => {
        if (callback) callback.call({ lastID: res.insertId || 1 }, null);
      })
      .catch(err => {
        if (callback) callback(err);
      });
  }
};

// Inicialização síncrona das tabelas no formato PostgreSQL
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
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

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

    // 4. Tabela de Tarefas/Pedidos (Estilo ClickUp)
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

    // 7. Tabela de Produtos (RED'ELICIAS)
    await db.exec(`
      CREATE TABLE IF NOT EXISTS products (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        description TEXT DEFAULT '',
        price DECIMAL(10, 2) NOT NULL DEFAULT 0.0,
        cascas INTEGER DEFAULT 1,
        image_url TEXT
      );
    `);

    // Seed Inicial de Colunas se o painel estiver vazio
    const boardCheck = await pool.query('SELECT COUNT(*) FROM boards');
    if (parseInt(boardCheck.rows[0].count) === 0) {
      const boardRes = await pool.query("INSERT INTO boards (name) VALUES ('RED''ELICIAS 2027') RETURNING id");
      const boardId = boardRes.rows[0].id;

      // Suas colunas personalizadas de produção
      const cols = ['PENDENTE', 'EM PRODUÇÃO', 'FINALIZADO', 'EMBALANDO', 'SEPARADO', 'ENTREGA', 'CONCLUÍDO'];
      for (let i = 0; i < cols.length; i++) {
        await pool.query('INSERT INTO columns (board_id, name, position) VALUES ($1, $2, $3)', [boardId, cols[i], i]);
      }
      console.log('⚡ Banco de dados Supabase inicializado com colunas padrões!');
    }

  } catch (err) {
    console.error('❌ Erro durante a inicialização do banco Supabase:', err);
  }
};

initDb();

module.exports = db;
