const fs = require('fs');
const path = require('path');
const db = require('../db');

async function runMigrations() {
  try {
    console.log('🔄 Iniciando runner de migrações...');

    await db.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id SERIAL PRIMARY KEY,
        migration_name VARCHAR(255) NOT NULL UNIQUE,
        executed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const { rows: executedRows } = await db.query(
      'SELECT migration_name FROM schema_migrations'
    );
    const executedMigrations = new Set(executedRows.map(r => r.migration_name));

    const migrationsDir = path.join(__dirname, 'migrations');
    
    if (!fs.existsSync(migrationsDir)) {
      console.error(`❌ Pasta de migrations não encontrada em: ${migrationsDir}`);
      process.exit(1);
    }

    const files = fs.readdirSync(migrationsDir)
      .filter(file => file.endsWith('.js'))
      .sort();

    for (const file of files) {
      if (executedMigrations.has(file)) {
        console.log(`🟡 [PULADA] ${file} já foi executada.`);
        continue;
      }

      console.log(`🚀 [EXECUTANDO] ${file}...`);
      const migrationPath = path.join(migrationsDir, file);
      const migration = require(migrationPath);

      await db.query('BEGIN');
      try {
        await migration.up(db);
        await db.query(
          'INSERT INTO schema_migrations (migration_name) VALUES ($1)',
          [file]
        );
        await db.query('COMMIT');
        console.log(`✅ [SUCESSO] ${file} executada com sucesso!`);
      } catch (err) {
        await db.query('ROLLBACK');
        console.error(`❌ [ERRO] Falha ao executar ${file}:`, err.message);
        throw err;
      }
    }

    console.log('✨ Todas as migrações estão atualizadas!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Falha fatal ao rodar migrações:', error);
    process.exit(1);
  }
}

runMigrations();
