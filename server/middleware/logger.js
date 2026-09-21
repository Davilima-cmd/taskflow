const fs = require("node:fs");
const path = require("node:path");

const LOGS_DIR = path.join(__dirname, "../logs");

function ensureLogsDirectory() {
  fs.mkdirSync(LOGS_DIR, { recursive: true });
}

ensureLogsDirectory();

function appendToLog(file, line) {
  try {
    // O diretório pode ter sido removido enquanto o servidor está em execução.
    // Garanta que ele exista antes de abrir o arquivo de log.
    ensureLogsDirectory();
    const fd = fs.openSync(
      path.join(LOGS_DIR, file),
      fs.O_CREAT | fs.O_WRONLY | fs.O_APPEND,
    );
    fs.writeSync(fd, line + "\n");
    fs.closeSync(fd);
  } catch (err) {
    console.error("? N?o foi poss?vel escrever log:", err.message);
  }
}

function safeBody(body) {
  try {
    const value = body && typeof body === "object" ? { ...body } : {};
    const sensitiveFields = [
      "password",
      "password_hash",
      "current_password",
      "new_password",
      "token",
      "access_token",
      "refresh_token",
      "authorization",
      "jwt",
    ];
    for (const field of sensitiveFields) {
      if (Object.prototype.hasOwnProperty.call(value, field)) {
        value[field] = "[REDACTED]";
      }
    }
    return JSON.stringify(value).slice(0, 300);
  } catch (_) {
    return "[non-serializable]";
  }
}

/**
 * ?? Logger de requisi??es HTTP (m?todo, ruta, status e dura??o).
 * Se o status ? >= 400, registra o corpo no arquivo logs/http-errors.log
 */
function requestLogger(req, res, next) {
  const started = Date.now();
  res.on("finish", () => {
    const ms = Date.now() - started;
    const requestPath = req.originalUrl || req.url || req.path || "/";
    const line =
      `${new Date().toISOString()} ${req.method} ${requestPath} -> ${res.statusCode} (${ms}ms)`;
    if (res.statusCode >= 400) {
      console.warn(`?? ${line}`);
      appendToLog(
        "http-errors.log",
        `${line} | body=${safeBody(req.body)}`,
      );
    } else {
      console.log(`?? ${line}`);
    }
  });
  return next();
}

/**
 * ?? Manejador central de errores (montado al final).
 * Devolve JSON limpo e registra o stack trace em logs/errors.log
 */
function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }
  const status = err.statusCode || err.status || 500;
  const message = err.message || "Erro interno do servidor.";

  console.error(
    `? [${new Date().toISOString()}] ${req.method} ${req.originalUrl || req.url || req.path} -> ${message}`,
  );

  appendToLog(
    "errors.log",
    JSON.stringify({
      time: new Date().toISOString(),
      method: req.method,
      path: req.originalUrl || req.url || req.path,
      status,
      message,
      stack: err.stack ? err.stack.split("\n").slice(0, 8).join(" | ") : "",
      body: safeBody(req.body),
    }),
  );

  return res.status(status).json({ error: message });
}

module.exports = { requestLogger, errorHandler };
