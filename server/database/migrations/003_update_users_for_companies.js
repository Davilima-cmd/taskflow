/**
 * Migration 003: Evolução da tabela de usuários para suporte a Multiempresa (SaaS)
 */

async function up(db) {
  const query = `
    -- Garante suporte a gen_random_uuid()
    CREATE EXTENSION IF NOT EXISTS "pgcrypto";

    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE,
      ADD COLUMN IF NOT EXISTS uuid UUID DEFAULT gen_random_uuid(),
      ADD COLUMN IF NOT EXISTS avatar_url TEXT,
      ADD COLUMN IF NOT EXISTS phone VARCHAR(20),
      ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMP WITH TIME ZONE,
      ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS created_by INTEGER,
      ADD COLUMN IF NOT EXISTS updated_by INTEGER,
      ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE;

    -- Garante unicidade do UUID do usuário
    DO $$      BEGIN        IF NOT EXISTS (         SELECT 1 FROM pg_constraint WHERE conname = 'users_uuid_key'       ) THEN         ALTER TABLE users ADD CONSTRAINT users_uuid_key UNIQUE (uuid);       END IF;     END $$;

    CREATE INDEX IF NOT EXISTS idx_users_company_id ON users(company_id);
    CREATE INDEX IF NOT EXISTS idx_users_uuid ON users(uuid);
    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
  `;

  await db.query(query);
  console.log('⏩ Migration 003: Tabela "users" atualizada com campos multiempresa e índices.');
}

async function down(db) {
  const query = `
    DROP INDEX IF EXISTS idx_users_email;
    DROP INDEX IF EXISTS idx_users_uuid;
    DROP INDEX IF EXISTS idx_users_company_id;

    ALTER TABLE users
      DROP CONSTRAINT IF EXISTS users_uuid_key,
      DROP COLUMN IF EXISTS deleted_at,
      DROP COLUMN IF EXISTS updated_by,
      DROP COLUMN IF EXISTS created_by,
      DROP COLUMN IF EXISTS is_active,
      DROP COLUMN IF EXISTS email_verified,
      DROP COLUMN IF EXISTS last_login_at,
      DROP COLUMN IF EXISTS phone,
      DROP COLUMN IF EXISTS avatar_url,
      DROP COLUMN IF EXISTS uuid,
      DROP COLUMN IF EXISTS company_id;
  `;

  await db.query(query);
  console.log('⏪ Migration 003: Alterações de multiempresa revertidas da tabela "users".');
}

module.exports = {
  id: '003_update_users_for_companies',
  up,
  down,
};
