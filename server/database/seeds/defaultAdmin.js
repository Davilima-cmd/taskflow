const bcrypt = require('bcrypt');

/**
 * Seed: defaultAdmin
 * Popula o banco com a empresa padrão e o primeiro usuário administrador.
 */
async function runSeed(db) {
  console.log('🌱 Executando Seed: defaultAdmin...');

  try {
    // 1. Cria ou recupera a Empresa Padrão (Red'elicias ERP / Master Tenant)
    const companyResult = await db.query(`
      INSERT INTO companies (
        trade_name,
        legal_name,
        cnpj,
        email,
        plan,
        status,
        primary_color
      ) VALUES (
        'Redelicias ERP',
        'Redelicias Alimentos LTDA',
        '00000000000191',
        'admin@redelicias.com.br',
        'ENTERPRISE',
        'ACTIVE',
        '#f43f5e'
      )
      ON CONFLICT (email) DO UPDATE SET updated_at = CURRENT_TIMESTAMP
      RETURNING id;
    `);

    const companyId = companyResult.rows[0].id;

    // 2. Hash da senha padrão do Administrador
    const defaultPassword = process.env.DEFAULT_ADMIN_PASSWORD || 'Admin@2026';
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(defaultPassword, saltRounds);

    // 3. Cria ou atualiza o Usuário Administrador Master
    await db.query(`
      INSERT INTO users (
        name,
        email,
        password,
        role,
        company_id,
        is_active,
        email_verified
      ) VALUES (
        'Administrador Master',
        'admin@redelicias.com.br',
        $1,
        'ADMIN',
        $2,
        TRUE,
        TRUE
      )
      ON CONFLICT (email) DO UPDATE SET
        company_id = EXCLUDED.company_id,
        role = 'ADMIN',
        is_active = TRUE;
    `, [hashedPassword, companyId]);

    console.log('✅ Seed defaultAdmin executado com sucesso!');
    console.log(`📌 Admin Criado: admin@redelicias.com.br (Senha: ${defaultPassword})`);

  } catch (error) {
    console.error('❌ Erro ao executar Seed defaultAdmin:', error.message);
    throw error;
  }
}

module.exports = {
  name: 'defaultAdmin',
  run: runSeed,
};
