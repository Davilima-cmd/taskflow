const fs = require('fs');
const path = require('path');
const db = require('../db');

async function runMigrations() {
  try {
    console.log('Iniciando migração...');

<<<<<<< HEAD
    // Cria a tabela de controle de migrações
=======
>>>>>>> 5c0d438 (fix: ajusta imports e atualiza servidor)
    await db.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id SERIAL PRIMARY KEY,
        migration_name VARCHAR(255) NOT NULL UNIQUE,
        executed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const { rows } = await db.query('SELECT migration_name FROM schema_migrations');
    const executed = new Set(rows.map(r => r.migration_name));

    const dir = path.join(__dirname, 'migrations');
    
    if (fs.existsSync(dir)) {
      const files = fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort();

      for (const file of files) {
        if (executed.has(file)) {
          console.log(`⏩ [PULADA] ${file}`);
          continue;
        }

        console.log(`[EXECUTANDO] ${file}...`);
        const migration = require(path.join(dir, file));

        await db.query('BEGIN');
        try {
          await migration.up(db);
          await db.query('INSERT INTO schema_migrations (migration_name) VALUES ($1)', [file]);
          await db.query('COMMIT');
          console.log(`[SUCESSO] ${file}`);
        } catch (e) {
          await db.query('ROLLBACK');
          console.error(`[ERRO] ${file}:`, e.message);
          throw e;
        }
      }
    }

    console.log('Migração concluída com sucesso!');
    process.exit(0);
  } catch (e) {
    console.error('Erro fatal:', e.message);
    process.exit(1);
  }
}

<<<<<<< HEAD
runMigrations();
=======
runMigrations();
>>>>>>> 5c0d438 (fix: ajusta imports e atualiza servidor)
