const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const http = require("node:http");
const { Server } = require("socket.io");
const path = require("node:path");
const fs = require("node:fs");
const jwt = require("jsonwebtoken");
// Caminho explícito: boot funciona com `node server/index.js` (cwd = raiz) e
// com `cd server && npm start`. Carrega server/.env independentemente de cwd.
require("dotenv").config({ path: path.join(__dirname, ".env") });

const { query, initDb, closeDb, exec } = require("./db");
const db = { query };
const { requireAuth } = require("./middleware/requireAuth");
const { requestLogger, errorHandler } = require("./middleware/logger");
const securityHeaders = require("./middleware/securityHeaders");
const auditTrail = require("./middleware/auditTrail");
const { registerEventListeners } = require("./modules/_eventListeners");
const wsHub = require("./modules/_ws");
const rateLimit = require("./middleware/rateLimiter");

const authRoutes = require("./routes/auth");
const companiesRoutes = require("./modules/companies/companiesRoutes");
const dashboardRoutes = require("./modules/dashboard");
const pedidosRoutes = require("./modules/pedidos");
const financeiroRoutes = require("./modules/financeiro");
const faturamentoRoutes = require("./modules/faturamento");
const documentosSaidaRoutes = require("./modules/documentos_saida");
const orcamentosRoutes = require("./modules/orcamentos");
const industriaRoutes = require("./modules/industria");
const omsRoutes = require("./modules/oms");
const comprasRoutes = require("./modules/compras");
const catalogoRoutes = require("./modules/catalogo");
const vendedoresRoutes = require("./modules/vendedores");
const pdvRoutes = require("./modules/pdv");
const autoAtendimento = require("./modules/autoatendimento");
const chatRoutes = require("./modules/chat");
const usuariosRoutes = require("./modules/usuarios");
const integracaoRoutes = require("./modules/integracao");
const estoqueRoutes = require("./modules/estoque");
const auditRoutes = require("./modules/audit");
const notificationsRoutes = require("./modules/notifications");
const iaRoutes = require("./modules/ia");

const JWT_SECRET = process.env.JWT_SECRET;
let PORT = Number(process.env.PORT) || 3001;

const app = express();
app.disable("x-powered-by");

// Health check para o host (Render: Health Check Path = /health).
// Fora de /api de propósito: não passa pelo rate limit nem pela trilha de
// auditoria. Como o listen só acontece depois do initDb (migrations +
// seeds), responder 200 aqui já significa "banco inicializado e pronto".
// Sem esta rota, GET / cai no fallback SPA e retorna 404 no host da API
// (não há client/dist lá) — health check em / reprovaria o deploy.
app.get("/health", (req, res) => {
  res.status(200).json({ ok: true, service: "taskflow-api" });
});
const server = http.createServer(app);

const uploadsDir = path.join(__dirname, "public/uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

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
  },
  credentials: true,
};

app.use(cors(corsOptions));
app.use(helmet());
app.use(securityHeaders);

// Rate limiting global para API
app.use("/api", rateLimit(100, 60000)); // 100 req/min por IP

// Rate limiting específico para rotas sensíveis (login, registro)
const authRateLimit = rateLimit(5, 60000); // 5 req/min por IP

const io = new Server(server, {
  cors: corsOptions,
  transports: ["websocket", "polling"],
});
wsHub.setIo(io);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ limit: "10mb", extended: true }));

app.use(requestLogger);
// Trilha de auditoria HTTP (criação/edição/exclusão/cancelamento em toda a API)
app.use("/api", auditTrail);

app.use("/uploads", express.static(uploadsDir));
app.use(express.static(path.join(__dirname, "../client/dist")));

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
app.use("/api/documentos-saida", documentosSaidaRoutes);
app.use("/api/orcamentos", orcamentosRoutes);
app.use("/api/industria", industriaRoutes);
app.use("/api/oms", omsRoutes);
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
app.use("/api/audit", auditRoutes);
app.use("/api/auditoria", auditRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/notificacoes", notificationsRoutes);
app.use("/api/ia", iaRoutes);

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

// Sala do OMS (Passo 7): mesma isolação por empresa do chat. O módulo
// OMS emite `oms:*` nela (ver server/modules/oms/service.js, emitirOms)
// e as telas Cozinha/Motorista entram com `socket.emit("oms:join")`.
function omsRoom(companyId) {
  return `company:${companyId}:oms`;
}

io.on("connection", (socket) => {
  socket.on("join", (channel) => {
    try {
      socket.join(chatRoom(socket.user.company_id, channel));
    } catch (err) {
      console.error("[socket.join]:", err.message);
    }
  });

  // OMS (Passo 7): entra na sala da empresa para receber `oms:*`
  // (entrega atualizada, rota criada, separação concluída). Sem este
  // handler as telas Cozinha/Motorista só recebem o polling de 30 s.
  socket.on("oms:join", () => {
    try {
      socket.join(omsRoom(socket.user.company_id));
    } catch (err) {
      console.error("[socket.oms:join]:", err.message);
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
      registerEventListeners();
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

app.use((req, res, next) => {
  const requestPath = req.originalUrl || req.url || req.path || "/";
  if (requestPath.startsWith("/api") || requestPath.startsWith("/uploads")) {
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

module.exports = { app, server, io, db, JWT_SECRET, PORT, initDb, closeDb };

