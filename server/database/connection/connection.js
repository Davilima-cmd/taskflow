const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production'
    ? { rejectUnauthorized: false }
    : false,
});

// Evento disparado quando a conexão é estabelecida
pool.on('connect', () => {
  console.log('🟢 PostgreSQL conectado com sucesso.');
});

// Evento para capturar erros inesperados
pool.on('error', (err) => {
  console.error('❌ Erro inesperado na conexão com o PostgreSQL:', err);
});

// Exporta apenas o pool de conexão
module.exports = pool;
