const express = require("express");
const cors = require("cors");
const http = require("node:http");
const { Server } = require("socket.io");
const path = require("node:path");
const fs = require("node:fs");
const jwt = require("jsonwebtoken");
require("dotenv").config();

<<<<<<< HEAD
const { query, initDb, closeDb, exec } = require("./db");
const db = { query };
const { requireAuth } = require("./middleware/requireAuth");
const { requestLogger, errorHandler } = require("./middleware/logger");
const wsHub = require("./modules/_ws");
=======
// Importa a conexão e a função de inicialização do banco
const { query, initDb, pool } = require('./db');
const db = { query }; // Wrapper de compatibilidade
const { requireAuth, requireRole } = require('./middleware/requireAuth');
>>>>>>> 902685b7f0ef7f67ecbceb3085921c6faa04f49c

const authRoutes = require("./routes/auth");
const companiesRoutes = require("./modules/companies/companiesRoutes");
const dashboardRoutes = require("./modules/dashboard");
const pedidosRoutes = require("./modules/pedidos");
const financeiroRoutes = require("./modules/financeiro");
const faturamentoRoutes = require("./modules/faturamento");
const comprasRoutes = require("./modules/compras");
const catalogoRoutes = require("./modules/catalogo");
const vendedoresRoutes = require("./modules/vendedores");
const pdvRoutes = require("./modules/pdv");
const autoAtendimento = require("./modules/autoatendimento");
const chatRoutes = require("./modules/chat");
const usuariosRoutes = require("./modules/usuarios");
const integracaoRoutes = require("./modules/integracao");
const estoqueRoutes = require("./modules/estoque");

<<<<<<< HEAD
const JWT_SECRET = process.env.JWT_SECRET;
let PORT = Number(process.env.PORT) || 3001;
=======
// Módulos
const companiesRoutes = require('./modules/companies/companiesRoutes');

// Função auxiliar para carregar rotas opcionais com segurança
const safeRequire = (routePath) => {
  try {
    return require(routePath);
  } catch (err) {
    console.warn(`⚠️ Rota opcional não encontrada (${routePath}). Ignorando...`);
    return null;
  }
};

const financeRoutes = safeRequire('./routes/finance');
const ingredientsRoutes = safeRequire('./routes/ingredients');
const productIngredientsRoutes = safeRequire('./routes/productIngredients');
const dashboardRoutes = safeRequire('./routes/dashboard');

// Validação de variáveis críticas
if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') {
  console.warn('⚠️ ALERTA DE SEGURANÇA: JWT_SECRET não definida no ambiente de produção!');
}

const JWT_SECRET = process.env.JWT_SECRET || 'redelicias_erp_secret_key_2026';
const PORT = process.env.PORT || 4000;
>>>>>>> 902685b7f0ef7f67ecbceb3085921c6faa04f49c

const app = express();
const server = http.createServer(app);

const uploadsDir = path.join(__dirname, "public/uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

<<<<<<< HEAD
const allowedOrigins = new Set(
  (
    process.env.CORS_ORIGINS ||
    "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173,http://127.0.0.1:3000"
  )
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
);

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.has(origin)) {
      return callback(null, true);
    }
    return callback(new Error("Origem bloqueada pelo CORS."));
=======
// Configuração flexível de CORS para Produção e Desenvolvimento
const allowedOrigins = process.env.FRONTEND_URL ? process.env.FRONTEND_URL.split(',') : ['*'];

const corsOptions = {
  origin: (origin, callback) => {
    // Permite conexões sem origin (Postman/Mobile) ou requisições locais/desenvolvimento
    if (!origin || process.env.NODE_ENV !== 'production') return callback(null, true);
    if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(null, true); // Mantido permissivo conforme padrão atual do projeto
>>>>>>> 902685b7f0ef7f67ecbceb3085921c6faa04f49c
  },
  credentials: true,
};
app.use(cors(corsOptions));

const io = new Server(server, {
  cors: corsOptions,
  transports: ["websocket", "polling"],
});
wsHub.setIo(io);

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

app.use(requestLogger);

<<<<<<< HEAD
app.use("/uploads", express.static(uploadsDir));
app.use(express.static(path.join(__dirname, "../client/dist")));
=======
// ----------------------------------------------------------------------------
// 🟢 ROTA DE HEALTH CHECK (Pings do Cron-job.org / Render)
// ----------------------------------------------------------------------------
app.get(['/health', '/ping'], (req, res) => {
  res.status(200).json({ status: 'OK', uptime: process.uptime(), timestamp: new Date() });
});

// ----------------------------------------------------------------------------
// 📌 ROTAS DA API REST (Duplo Mapeamento para garantir compatibilidade)
// ----------------------------------------------------------------------------
>>>>>>> 902685b7f0ef7f67ecbceb3085921c6faa04f49c

// ============================================================================
// ??? RUTAS DA API REST (/api/...)
// ============================================================================

app.use("/api/auth", authRoutes);
app.use("/auth", authRoutes);
app.use("/api/users", usuariosRoutes);
app.use("/api/usuarios", usuariosRoutes);
app.use("/api/companies", companiesRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/pedidos", pedidosRoutes);
app.use("/api/board", pedidosRoutes);
app.use("/api/orders", pedidosRoutes);
app.use("/api/tasks", pedidosRoutes);
app.use("/api/finance", financeiroRoutes);
app.use("/api/financeiro", financeiroRoutes);
app.use("/api/faturamento", faturamentoRoutes);
app.use("/api/compras", comprasRoutes);
app.use("/api/products", catalogoRoutes);
app.use("/api/catalogo", catalogoRoutes);
app.use("/api/sellers", vendedoresRoutes);
app.use("/api/vendedores", vendedoresRoutes);
app.use("/api/pdv", pdvRoutes);
app.use("/api/autoatendimento", autoAtendimento.router);
app.use("/api/public", autoAtendimento.publicRouter);
app.use("/api/chat", chatRoutes);
app.use("/api/integracao", integracaoRoutes);
app.use("/api/estoque", estoqueRoutes);

// ============================================================================
// WEBSOCKETS - Chat interno em tempo real (JWT via handshake auth)
// ============================================================================
io.use((socket, next) => {
  try {
    const rawAuth =
      socket.handshake && socket.handshake.headers
        ? socket.handshake.headers.authorization || ""
        : "";
    const token =
      (socket.handshake &&
        socket.handshake.auth &&
        socket.handshake.auth.token) ||
      (socket.handshake &&
        socket.handshake.query &&
        socket.handshake.query.token) ||
      String(rawAuth).replace(/^Bearer\s+/i, "");
    if (!token) return next(new Error("Token de autenticação ausente."));
    const decoded = jwt.verify(token, JWT_SECRET);
    socket.user = {
      id: decoded.id,
      name: decoded.name,
      email: decoded.email,
      role: decoded.role,
      company_id: decoded.company_id || decoded.companyId || null,
    };
    if (!socket.user.company_id) {
      return next(new Error("Usuário sem empresa associada."));
    }
    return next();
  } catch (err) {
    console.warn("Socket sem auth valida:", err.message);
    return next(new Error("Token de autenticação inválido."));
  }
});

function chatRoom(companyId, channel) {
  const normalizedChannel = String(channel || "geral")
    .trim()
    .replace(/[^a-zA-Z0-9:_-]/g, "")
    .slice(0, 100) || "geral";
  return `company:${companyId}:chat:${normalizedChannel}`;
}

io.on("connection", (socket) => {
  socket.on("join", (channel) => {
    try {
      socket.join(chatRoom(socket.user.company_id, channel));
    } catch (err) {
      console.error("[socket.join]:", err.message);
    }
  });

  socket.on("chat:message", async (payload) => {
    try {
      const channel = (payload && payload.channel) || "geral";
      const room = chatRoom(socket.user.company_id, channel);
      const content = String((payload && payload.content) || "").slice(0, 4000);
      const userId =
        (socket.user && socket.user.id) || (payload && payload.user_id) || null;
      if (!content.trim() || !userId) return;
      const result = await db.query(
        "INSERT INTO messages (channel, user_id, company_id, content) OUTPUT INSERTED.id VALUES ($1, $2, $3, $4)",
        [channel, userId, socket.user.company_id, content],
      );
      const first = (result.rows && result.rows[0]) || {};
      const msg = {
        id: first.id || first.ID || null,
        channel: channel,
        user_id: userId,
        user_name: (socket.user && socket.user.name) || "Usuario",
        content: content,
        created_at: new Date().toISOString(),
      };
      io.to(room).emit("chat:message", msg);
    } catch (err) {
      console.error("[socket chat:message]:", err.message);
      socket.emit("chat:error", {
        error: "Nao foi possivel enviar a mensagem.",
      });
    }
  });

  socket.on("chat:delete", async (payload) => {
    try {
      const id = Number(payload && payload.id);
      const userId = socket.user && socket.user.id;
      if (!id || !userId) return;
      await db.query(
        "DELETE FROM messages WHERE id = $1 AND user_id = $2 AND company_id = $3",
        [id, userId, socket.user.company_id],
      );
      const channel = (payload && payload.channel) || "geral";
      io.to(chatRoom(socket.user.company_id, channel)).emit("chat:deleted", {
        id: id,
      });
    } catch (err) {
      console.error("[socket chat:delete]:", err.message);
    }
  });
});

// ============================================================================
// ??? FALLBACK SPA (frontend build de React)
// ============================================================================
// ============================================================================
// BOOT - initDb + listen (obrigatorio: sem isso o servidor nunca sobe)
// ============================================================================
const _onlyModule = require.main !== module;

function startServer() {
  initDb()
    .then(() => {
      const candidatePorts = [
        PORT,
        PORT + 1,
        PORT + 2,
        PORT + 3,
        PORT + 4,
        PORT + 5,
      ];
      const tryListen = (index = 0) => {
        const port = candidatePorts[index];
        server
          .listen(port, "0.0.0.0", () => {
            PORT = port;
            console.log("Servidor Redelicias ERP rodando na porta " + PORT);
          })
          .on("error", (err) => {
            if (
              err &&
              err.code === "EADDRINUSE" &&
              index < candidatePorts.length - 1
            ) {
              console.warn(
                `Porta ${port} ocupada. Tentando ${candidatePorts[index + 1]}...`,
              );
              tryListen(index + 1);
              return;
            }
            console.error(
              "Falha ao iniciar o servidor HTTP:",
              err && err.message ? err.message : err,
            );
            process.exit(1);
          });
      };

      tryListen();
    })
    .catch((err) => {
      console.error(
        "Falha ao inicializar o banco:",
        err && err.message ? err.message : err,
      );
      process.exit(1);
    });
}

if (!_onlyModule) {
  startServer();
}

const _shutdown = async (signal) => {
  try {
    console.log("Encerrando servidor (" + signal + ")...");
    await new Promise((resolve) => server.close(resolve));
    await closeDb();
  } catch (err) {
    console.error("Erro no shutdown:", err.message);
  } finally {
    process.exit(0);
  }
};
process.on("SIGINT", () => _shutdown("SIGINT"));
process.on("SIGTERM", () => _shutdown("SIGTERM"));

<<<<<<< HEAD
app.use((req, res, next) => {
  const requestPath = req.originalUrl || req.url || req.path || "/";
  if (requestPath.startsWith("/api") || requestPath.startsWith("/uploads")) {
=======
app.get('/api/chat/:channel/history', requireAuth, handleChatHistory);
app.get('/chat/:channel/history', requireAuth, handleChatHistory);

// 🌐 SPA Catch-All (Redireciona rotas de frontend para o index.html do React)
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/health') || req.path.startsWith('/ping')) {
>>>>>>> 902685b7f0ef7f67ecbceb3085921c6faa04f49c
    return next();
  }
  const indexPath = path.join(__dirname, "../client/dist/index.html");
  if (fs.existsSync(indexPath)) {
    return res.sendFile(indexPath);
  }
  return res
    .status(404)
    .send(
      "Servidor Ativo. Frontend (build do React) n?o encontrado em client/dist.",
    );
});

app.use("/api", (req, res) => {
  res.status(404).json({ error: "Ruta da API n?o encontrada." });
});
app.use(errorHandler);

<<<<<<< HEAD
module.exports = { app, server, io, db, JWT_SECRET, PORT, initDb, closeDb };
=======
io.on('connection', (socket) => {
  const user = socket.user;

  socket.on('join', (channel) => {
    socket.join(channel);
  });

  socket.on('chat:message', async ({ channel, content, file }) => {
    if (!user || (!content && !file)) return;

    const targetChannel = channel || 'geral';
    const textContent = content ? content.trim() : '';

    try {
      let insertedId = Date.now();

      try {
        const insertQuery = `
          INSERT INTO messages (channel, user_id, content) 
          VALUES ($1, $2, $3) 
          RETURNING id
        `;
        const dbRes = await db.query(insertQuery, [targetChannel, user.id, textContent]);
        if (dbRes.rows && dbRes.rows[0]) {
          insertedId = dbRes.rows[0].id;
        }
      } catch (dbErr) {
        console.warn('⚠️ Nota da base de dados no chat:', dbErr.message);
      }

      const message = {
        id: insertedId,
        channel: targetChannel,
        content: textContent,
        file: file || null,
        user_id: user.id,
        user_name: user.name || 'Usuário',
        user_color: user.color || '#e11d48',
        created_at: new Date().toISOString(),
      };

      io.to(targetChannel).emit('chat:message', message);
    } catch (err) {
      console.error('❌ Erro ao processar mensagem no chat:', err);
    }
  });

  socket.on('chat:delete', async ({ id, channel }) => {
    if (!user || !id) return;

    try {
      try {
        const deleteQuery = `DELETE FROM messages WHERE id = $1 AND user_id = $2`;
        await db.query(deleteQuery, [id, user.id]);
      } catch (dbErr) {
        console.warn('⚠️ Nota ao deletar do banco:', dbErr.message);
      }

      io.to(channel || 'geral').emit('chat:deleted', { id });
    } catch (err) {
      console.error('❌ Erro ao deletar mensagem:', err);
    }
  });
});

// ----------------------------------------------------------------------------
// 🚀 INICIALIZAÇÃO E GRACEFUL SHUTDOWN
// ----------------------------------------------------------------------------
initDb()
  .then(() => {
    server.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 Red'elicias ERP Server rodando na porta ${PORT}!`);
    });
  })
  .catch((err) => {
    console.error('❌ Falha crítica ao inicializar o banco de dados:', err);
    process.exit(1);
  });

// Fechamento limpo de conexões ao encerrar a instância na nuvem
const shutdown = () => {
  console.log('⏳ Encerrando conexões com o servidor e o banco de dados...');
  server.close(() => {
    if (pool) {
      pool.end(() => {
        console.log('✓ Pool do PostgreSQL finalizado com sucesso.');
        process.exit(0);
      });
    } else {
      process.exit(0);
    }
  });
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
>>>>>>> 902685b7f0ef7f67ecbceb3085921c6faa04f49c
