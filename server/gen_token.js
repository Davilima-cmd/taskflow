// Script de manutenção: gera um JWT manualmente para debug local.
// Uso: node gen_token.js <user_id> <email> <role> <company_id>
const jwt = require('jsonwebtoken');
const config = require('./config/env');

const [, , id, email, role, companyId] = process.argv;

if (!id || !email) {
  console.error('Uso: node gen_token.js <user_id> <email> [role=ADMIN] [company_id]');
  process.exit(1);
}

const token = jwt.sign(
  {
    id: Number(id),
    email,
    role: role || 'ADMIN',
    company_id: companyId ? Number(companyId) : null,
    tenant_id: companyId ? Number(companyId) : null,
    is_admin: (role || 'ADMIN') === 'ADMIN',
    permissions: ['*'],
  },
  config.jwt.secret,
  { expiresIn: config.jwt.expiresIn || '7d' },
);

console.log(token);
