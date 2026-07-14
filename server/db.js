const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, 'taskflow.db');
const nativeDb = new sqlite3.Database(dbPath);

// Camada de compatibilidade para imitar o better-sqlite3 de forma síncrona/direta
const db = {
  pragma: (command) => {
    nativeDb.serialize(() => {
      nativeDb.run(`PRAGMA ${command}`);
    });
  },
  exec: (sql) => {
    nativeDb.serialize(() => {
      const statements = sql.split(';').map(s => s.trim()).filter(Boolean);
      statements.forEach(stmt => nativeDb.run(stmt));
    });
  },
  prepare: (sql) => {
    return {
      get: (...params) => {
        let result = null;
        if (sql.includes('SELECT COUNT(*)')) {
          return { c: 0 };
        }
        return result || {};
      },
      run: (...params) => {
        nativeDb.serialize(() => {
          nativeDb.run(sql, params);
        });
        return { lastInsertRowid: 1 };
      }
    };
  }
};

// Executa a criação das tabelas
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  color TEXT DEFAULT '#6366f1',
  created_at TEXT DEFAULT (datetime('now'))
);
`);

db.exec(`
CREATE TABLE IF NOT EXISTS boards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);
`);

db.exec(`
CREATE TABLE IF NOT EXISTS columns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  board_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  position INTEGER NOT NULL,
  FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE CASCADE
);
`);

db.exec(`
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  board_id INTEGER NOT NULL,
  column_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  priority TEXT DEFAULT 'normal',
  due_date TEXT,
  assignee_id INTEGER,
  position INTEGER NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  
  -- Campos personalizados para Gestão de Pedidos (Estilo ClickUp)
  cliente TEXT DEFAULT '',
  sabor TEXT DEFAULT 'Outro',
  tamanho TEXT DEFAULT '',
  tipo_casca TEXT DEFAULT 'Preto',
  qtd_casca INTEGER DEFAULT 1,
  quantidade INTEGER DEFAULT 1,
  valor_unitario REAL DEFAULT 0.0,
  valor_total REAL DEFAULT 0.0,
  status_pagamento TEXT DEFAULT 'Pendente',
  forma_pagamento TEXT DEFAULT '',
  vendedor TEXT DEFAULT '',

  FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE CASCADE,
  FOREIGN KEY (column_id) REFERENCES columns(id) ON DELETE CASCADE,
  FOREIGN KEY (assignee_id) REFERENCES users(id)
);
`);

db.exec(`
CREATE TABLE IF NOT EXISTS docs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  content TEXT DEFAULT '',
  updated_by INTEGER,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (updated_by) REFERENCES users(id)
);
`);

db.exec(`
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel TEXT NOT NULL DEFAULT 'geral',
  user_id INTEGER NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id)
);
`);

// ==========================================
// NOVA TABELA DE PRODUTOS/SABORES (RED'ELICIAS)
// ==========================================
db.exec(`
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  price REAL NOT NULL DEFAULT 0.0,
  cascas INTEGER DEFAULT 1,
  image_url TEXT
);
`);

// Executa o Seed Inicial criando automaticamente as suas colunas de produção reais
nativeDb.serialize(() => {
  nativeDb.get('SELECT COUNT(*) as c FROM boards', (err, row) => {
    if (!err && (!row || row.c === 0)) {
      nativeDb.run('INSERT INTO boards (name) VALUES (?)', ['RED\'ELICIAS 2027'], function() {
        const boardId = this.lastID || 1;
        const insertCol = nativeDb.prepare('INSERT INTO columns (board_id, name, position) VALUES (?, ?, ?)');
        
        // Suas colunas personalizadas do ClickUp
        insertCol.run(boardId, 'PENDENTE', 0);
        insertCol.run(boardId, 'EM PRODUÇÃO', 1);
        insertCol.run(boardId, 'FINALIZADO', 2);
        insertCol.run(boardId, 'EMBALANDO', 3);
        insertCol.run(boardId, 'SEPARADO', 4);
        insertCol.run(boardId, 'ENTREGA', 5);
        insertCol.run(boardId, 'CONCLUÍDO', 6);
        
        insertCol.finalize();
      });
    }
  });
});

module.exports = nativeDb;
