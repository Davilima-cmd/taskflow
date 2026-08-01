/**
 * Schema oficial da tabela 'companies' (Multi-tenant base)
 * Define a estrutura conceitual de campos e colunas da entidade.
 */

const companiesSchema = {
  tableName: 'companies',
  columns: {
    id: { type: 'SERIAL', primaryKey: true },
    name: { type: 'VARCHAR(255)', nullable: false },
    trade_name: { type: 'VARCHAR(255)', nullable: true },
    cnpj: { type: 'VARCHAR(18)', unique: true, nullable: true },
    logo_url: { type: 'TEXT', nullable: true },
    phone: { type: 'VARCHAR(20)', nullable: true },
    email: { type: 'VARCHAR(255)', nullable: true },
    plan: { type: 'VARCHAR(50)', defaultValue: "'FREE'" },
    status: { type: 'VARCHAR(20)', defaultValue: "'ACTIVE'" },
    created_at: { type: 'TIMESTAMP', defaultValue: 'CURRENT_TIMESTAMP' },
    updated_at: { type: 'TIMESTAMP', defaultValue: 'CURRENT_TIMESTAMP' },
  },
};

module.exports = companiesSchema;
