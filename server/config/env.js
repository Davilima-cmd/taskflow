require('dotenv').config();

const env = process.env.NODE_ENV || 'development';

const config = {
  // Configurações do Servidor
  server: {
    port: parseInt(process.env.PORT, 10) || 4000,
  },

  // Configurações do Banco de Dados
  database: {
    url: process.env.DATABASE_URL || '',
  },

  // Configurações do JSON Web Token (JWT)
  jwt: {
    secret: process.env.JWT_SECRET || 'redelicias_erp_secret_key_2026',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },

  // Configurações do Cliente / Frontend (CORS)
  client: {
    url: process.env.CLIENT_URL || process.env.FRONTEND_URL || 'http://localhost:5173',
  },

  // Estado e Flags do Ambiente
  environment: {
    nodeEnv: env,
    isDevelopment: env === 'development',
    isProduction: env === 'production',
    isTest: env === 'test',
  },
};

module.exports = config;
