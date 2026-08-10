const { Pool } = require('pg');
const config = require('../../config/env');

const connectionString = config.database.url || process.env.DATABASE_URL;

if (!connectionString) {
  console.warn('⚠️ AVISO: DATABASE_URL não foi definida nas variáveis de ambiente!');
}

const pool = new Pool({
  connectionString,
  ssl: config.environment.isProduction
    ? { rejectUnauthorized: false }
    : false,
});

// Evento disparado quando uma nova conexão é estabelecida
pool.on('connect', () => {
  console.log('🟢 PostgreSQL conectado com sucesso.');
});

// Evento para capturar erros inesperados em clientes inativos no pool
pool.on('error', (err) => {
  console.error('❌ Erro inesperado no pool do PostgreSQL:', err);
});

// Exporta o pool e uma função utilitária query
module.exports = {
  pool,
  query: (text, params) => pool.query(text, params),
};
