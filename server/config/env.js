const path = require("node:path");
// Caminho explícito: o boot funciona tanto a partir da raiz (`node server/index.js`)
// quanto de dentro de `server/` — sem depender de process.cwd().
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const env = process.env.NODE_ENV || "development";

if (!process.env.JWT_SECRET) {
  throw new Error(
    "JWT_SECRET é obrigatório. Defina a variável de ambiente antes de iniciar o servidor.",
  );
}

const config = {
  // Configurações do Servidor
  server: {
    port: parseInt(process.env.PORT, 10) || 4000,
  },

  // Configurações do Banco de Dados
  database: {
    url: process.env.DATABASE_URL || "",
    host: process.env.DB_HOST || "localhost",
    port: parseInt(process.env.DB_PORT, 10) || 1433,
    user: process.env.DB_USER,
    name: process.env.DB_NAME || "taskflow",
    encrypt: String(process.env.DB_ENCRYPT || "true").toLowerCase() !== "false",
  },

  // Configurações do JSON Web Token (JWT)
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  },

  // Configurações do Cliente / Frontend (CORS)
  client: {
    url:
      process.env.CLIENT_URL ||
      process.env.FRONTEND_URL ||
      "http://localhost:5173",
  },

  // Estado e Flags do Ambiente
  environment: {
    nodeEnv: env,
    isDevelopment: env === "development",
    isProduction: env === "production",
    isTest: env === "test",
  },
};

module.exports = config;
