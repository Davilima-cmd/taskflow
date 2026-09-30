// ATENÇÃO: runner LEGADO (PostgreSQL) — desconectado do boot e NÃO deve ser executado.
// Motivo: o banco oficial do produto é SQL Server (T-SQL). Ver server/ARCHITECTURE.md, seção 0.
// O runner oficial é `server/database/runMigrations.js`, que aplica `server/database/migrations/NNN_*.sql`.
const fs = require('fs');
const path = require('path');
const db = require('../db');

async function runMigrations() {
  try {
    console.log('🚀 Iniciando controle de migrações do banco de dados...');

    // 1. Cria a tabela de controle de migrações executadas (se não existir)
    await db.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id SERIAL PRIMARY KEY,
        migration_name VARCHAR(255) NOT NULL UNIQUE,
        executed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 2. Busca todas as migrações já executadas
    const { rows } = await db.query('SELECT migration_name FROM schema_migrations');
    const executed = new Set(rows.map(r => r.migration_name));

    const dir = path.join(__dirname, 'migrations');

    if (fs.existsSync(dir)) {
      // Ordena os arquivos para execução em ordem sequencial (001, 002, 003...)
      const files = fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort();

      for (const file of files) {
        if (executed.has(file)) {
          console.log(`⏩ [PULADA] ${file}`);
          continue;
        }

        console.log(`⏳ [EXECUTANDO] ${file}...`);
        const migration = require(path.join(dir, file));

        // Executa a migration dentro de uma transação isolada
        await db.query('BEGIN');
        try {
          await migration.up(db);
          await db.query('INSERT INTO schema_migrations (migration_name) VALUES ($1)', [file]);
          await db.query('COMMIT');
          console.log(`✅ [SUCESSO] ${file}`);
        } catch (e) {
          await db.query('ROLLBACK');
          console.error(`❌ [ERRO] Falha na migration ${file}:`, e.message);
          throw e;
        }
      }
    }

    console.log('🎉 Migrações concluídas com sucesso!');
    process.exit(0);
  } catch (e) {
    console.error('💥 Erro fatal durante as migrações:', e.message);
    process.exit(1);
  }
}

runMigrations();
