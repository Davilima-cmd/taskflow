/**
 * Schema oficial da tabela 'companies' (Multi-tenant SaaS Base)
 * Alinhado com as migrations do PostgreSQL.
 */

const companiesSchema = {
  tableName: 'companies',
  columns: {
    id: { type: 'SERIAL', primaryKey: true },
    uuid: { type: 'UUID', unique: true, defaultValue: 'gen_random_uuid()' },
    
    // Identificação
    trade_name: { type: 'VARCHAR(255)', nullable: false },
    legal_name: { type: 'VARCHAR(255)', nullable: false },
    cnpj: { type: 'VARCHAR(18)', unique: true, nullable: false },
    
    // Contato
    email: { type: 'VARCHAR(255)', unique: true, nullable: false },
    phone: { type: 'VARCHAR(20)', nullable: true },
    whatsapp: { type: 'VARCHAR(20)', nullable: true },

    // Inscrições
    state_registration: { type: 'VARCHAR(50)', nullable: true },
    municipal_registration: { type: 'VARCHAR(50)', nullable: true },

    // Endereço
    zip_code: { type: 'VARCHAR(8)', nullable: true },
    street: { type: 'VARCHAR(255)', nullable: true },
    number: { type: 'VARCHAR(20)', nullable: true },
    district: { type: 'VARCHAR(100)', nullable: true },
    city: { type: 'VARCHAR(100)', nullable: true },
    state: { type: 'VARCHAR(2)', nullable: true },
    country: { type: 'VARCHAR(50)', defaultValue: "'Brasil'" },

    // Personalização / Branding
    logo_url: { type: 'TEXT', nullable: true },
    primary_color: { type: 'VARCHAR(7)', defaultValue: "'#f43f5e'" },
    secondary_color: { type: 'VARCHAR(7)', nullable: true },

    // SaaS
    plan: { type: 'VARCHAR(50)', defaultValue: "'FREE'", nullable: false },
    status: { type: 'VARCHAR(50)', defaultValue: "'ACTIVE'", nullable: false },

    // Auditoria
    created_at: { type: 'TIMESTAMP WITH TIME ZONE', defaultValue: 'CURRENT_TIMESTAMP' },
    updated_at: { type: 'TIMESTAMP WITH TIME ZONE', defaultValue: 'CURRENT_TIMESTAMP' },
    deleted_at: { type: 'TIMESTAMP WITH TIME ZONE', nullable: true },
  },
};

module.exports = companiesSchema;
