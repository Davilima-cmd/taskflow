/**
 * Camada de dados oficial do ERP — SQL Server (Azure SQL) via driver `mssql`.
 *
 * DECISÃO DE ARQUITETURA (definitiva):
 *   O banco de dados oficial do produto é SQL Server. Não há migração para
 *   PostgreSQL e nenhum código novo deve ser escrito pensando em Postgres.
 *   Menções a "PostgreSQL" em documentação histórica do repositório são
 *   resquício de um texto genérico e NÃO se aplicam a este produto.
 *   As regras de fundo valem igualmente em SQL Server: integridade referencial,
 *   foreign keys, índices, constraints, transações, migrations versionadas,
 *   soft delete, isolamento por empresa (`company_id`) e performance — muda
 *   apenas a sintaxe/dialeto (T-SQL).
 *   Ver também: server/ARCHITECTURE.md (seção "Banco de dados").
 */
const path = require("node:path");
const sql = require("mssql");
// Caminho explícito: funciona com `node server/index.js` (cwd = raiz) e com
// `cd server && npm start` (cwd = server). Nunca vaza para variáveis externas.
require("dotenv").config({ path: path.join(__dirname, ".env") });
const runMigrations = require("./database/migrationRunner");
const bootstrapBoardSeed = require("./database/seeds/bootstrapBoard");
const defaultAdminSeed = require("./database/seeds/defaultAdmin");


/**
 * Timeout por request (ms). O padrão subiu de 30s para 120s por causa do
 * primeiro boot: cada migration é UM batch (a 001 cria o schema inteiro) e
 * no Azure SQL free (serverless, vCore mínimo) esse batch pode passar de
 * 30s — o driver cancelaria a migration e o boot abortaria em loop.
 * Depois do primeiro boot, dá para voltar a 30000 via DB_REQUEST_TIMEOUT_MS.
 */
function requestTimeoutMs() {
  const parsed = Number(process.env.DB_REQUEST_TIMEOUT_MS);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 120000;
}

/**
 * Erros transitórios de conexão do Azure SQL. O principal é o 40613:
 * banco serverless pausado (o free pausa após ~15 min idle) — a primeira
 * conexão acorda o banco e FALHA com 40613; só a tentativa seguinte entra.
 * Sem retry, o boot morria com process.exit(1) e a primeira requisição
 * depois da pausa retornava 500. Erros de credencial/firewall NÃO são
 * transitórios: falham na hora, sem mascarar configuração errada.
 */
const TRANSIENT_DB_ERROR_NUMBERS = new Set([
  40613, // banco indisponível / acordando de pausa
  40197, // erro ao processar a requisição (reconfiguração)
  40501, // serviço ocupado / throttling
  49918, 49919, 49920, // limites de recursos transitórios
]);
const TRANSIENT_DB_ERROR_CODES = new Set([
  "ETIMEOUT",
  "ECONNRESET",
  "ECONNABORTED",
  "ESOCKET",
]);

function isTransientConnectionError(err) {
  if (!err) return false;
  if (TRANSIENT_DB_ERROR_NUMBERS.has(Number(err.number))) return true;
  if (TRANSIENT_DB_ERROR_CODES.has(String(err.code || ""))) return true;
  return /\b40613\b/.test(String(err.message || ""));
}

const CONNECT_RETRY_DELAYS_MS = [5000, 10000, 20000, 30000, 30000];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildConfig() {
  const encrypt =
    String(process.env.DB_ENCRYPT || "true").toLowerCase() !== "false";
  const trustServerCertificate = process.env.DB_TRUST_CERT === "true";
  if (trustServerCertificate && process.env.NODE_ENV === "production") {
    throw new Error(
      "DB_TRUST_CERT=true não é permitido em produção; valide o certificado do SQL Server.",
    );  }

  if (process.env.DATABASE_URL) {
    const raw = process.env.DATABASE_URL.trim();
    try {
      const parsed = new URL(raw.replace(/^jdbc:/i, ""));
      return {
        server: parsed.hostname,
        port: Number(parsed.port) || 1433,
        user: decodeURIComponent(parsed.username),
        password: decodeURIComponent(parsed.password),
        database: parsed.pathname.replace(/^\//, ""),
        options: {
          encrypt,
          trustServerCertificate,
          enableArithAbort: true,
        },
        pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
        connectionTimeout: 60000,
        requestTimeout: requestTimeoutMs(),
      };
    } catch (err) {
      console.warn(
        "?? DATABASE_URL inv?lida, usando DB_HOST / DB_USER / DB_PASSWORD:",
        err.message,
      );
    }
  }
  const server = (
    process.env.DB_HOST ||
    process.env.DB_SERVER ||
    "localhost"
  ).trim();
  const user = process.env.DB_USER ? process.env.DB_USER.trim() : "";
  const password = process.env.DB_PASSWORD
    ? process.env.DB_PASSWORD.trim()
    : "";

  return {
    server,
    port: Number(process.env.DB_PORT) || 1433,
    user,
    password,
    database: (process.env.DB_NAME || "taskflow").trim(),
    options: {
      encrypt,
      trustServerCertificate,
      enableArithAbort: true,
    },
    pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
    connectionTimeout: 60000,
    requestTimeout: requestTimeoutMs(),
  };
}

let poolPromise = null;

async function connectPool(attempt = 0) {
  const pool = new sql.ConnectionPool(buildConfig());
  try {
    await pool.connect();
  } catch (err) {
    try {
      await pool.close();
    } catch (_) {
      /* pool que nem conectou: nada a fechar */
    }
    if (
      isTransientConnectionError(err) &&
      attempt < CONNECT_RETRY_DELAYS_MS.length
    ) {
      const delay = CONNECT_RETRY_DELAYS_MS[attempt];
      console.warn(
        `[db] conexão transitória falhou (${err.number || err.code || err.message}); ` +
          `banco pode estar acordando da pausa — nova tentativa em ${delay / 1000}s ` +
          `(${attempt + 1}/${CONNECT_RETRY_DELAYS_MS.length}).`,
      );
      await sleep(delay);
      return connectPool(attempt + 1);
    }
    throw err;
  }
  console.log("Azure SQL / SQL Server conectado com sucesso.");
  pool.on("error", (err) => {
    console.error("Erro inesperado no pool do SQL Server:", err);
  });
  return pool;
}

function getPool() {
  if (!poolPromise) {
    poolPromise = connectPool().catch((err) => {
      poolPromise = null;
      throw err;
    });
  }
  return poolPromise;
}

function quoteReservedTables(sqlText) {
  return sqlText
    .replace(/\bFROM\s+columns\b/gi, "FROM [columns]")
    .replace(/\bJOIN\s+columns\b/gi, "JOIN [columns]")
    .replace(/\bINTO\s+columns\b/gi, "INTO [columns]")
    .replace(/\bUPDATE\s+columns\b/gi, "UPDATE [columns]")
    .replace(/\bTABLE\s+columns\b/gi, "TABLE [columns]");
}

function translateReturning(sqlText) {
  const upperSql = sqlText.toUpperCase();
  const retIdx = upperSql.lastIndexOf(" RETURNING ");
  if (retIdx === -1) return sqlText;

  const returningList = sqlText
    .slice(retIdx + 11)
    .replace(/;\s*$/, "")
    .trim();
  let translated = sqlText.slice(0, retIdx);

  const isDelete = /^\s*DELETE\b/i.test(translated);
  const prefix = isDelete ? "DELETED" : "INSERTED";

  const outputList = returningList
    .split(",")
    .map((part) => {
      const token = part.trim();
      if (token === "*") return `${prefix}.*`;
      if (/\bINSERTED\b|\bDELETED\b/i.test(token)) return token;

      const spaceIdx = token.toUpperCase().lastIndexOf(" AS ");
      if (spaceIdx !== -1) {
        const col = token.slice(0, spaceIdx).trim();
        const alias = token.slice(spaceIdx + 4).trim();
        return `${prefix}.${col} AS ${alias}`;
      }
      return `${prefix}.${token}`;
    })
    .join(", ");

  const output = ` OUTPUT ${outputList} `;

  if (/^\s*INSERT\b/i.test(translated)) {
    if (/\bOUTPUT\b/i.test(translated)) return translated;
    return translated.replace(/\)\s*VALUES/i, `)${output}VALUES`);
  }

  if (/^\s*UPDATE\b/i.test(translated) || /^\s*DELETE\b/i.test(translated)) {
    if (/\bOUTPUT\b/i.test(translated)) return translated;

    const whereIdx = translated.toUpperCase().indexOf(" WHERE ");
    if (whereIdx !== -1) {
      return `${translated.slice(0, whereIdx)}${output}WHERE ${translated.slice(whereIdx + 7)}`;
    }
    return `${translated}${output}`;
  }

  return translated;
}

function translateLimit(sqlText) {
  const upperSql = sqlText.toUpperCase();
  const limitIdx = upperSql.lastIndexOf(" LIMIT ");
  if (limitIdx === -1) return sqlText;

  const afterLimit = sqlText
    .slice(limitIdx + 7)
    .replace(/;\s*$/, "")
    .trim();
  // SQL Server aceita TOP com valor literal ou parâmetro (TOP (@p1)).
  // A API usa placeholders $1, que são convertidos para @p1 mais adiante.
  if (!/^(\d+|\$\d+)$/.test(afterLimit)) return sqlText;

  const translated = sqlText.slice(0, limitIdx);
  if (/\bSELECT\s+TOP\b/i.test(translated)) return translated;

  return translated.replace(
    /\bSELECT\s+(DISTINCT\s+)?/i,
    (_, distinct = "") => `SELECT ${distinct}TOP (${afterLimit}) `,
  );
}

function translateSql(text) {
  let sqlText = String(text || "");

  sqlText = sqlText.replace(/\bNOW\(\)/gi, "GETDATE()");
  sqlText = sqlText.replace(
    /\bTO_CHAR\(([^,]+),\s*'YYYY-MM'\)/gi,
    "FORMAT($1, 'yyyy-MM')",
  );
  sqlText = sqlText.replace(/\bDATE\(([^)]+)\)/gi, "CAST($1 AS DATE)");
  sqlText = sqlText.replace(
    /\bGREATEST\(\s*0\s*,\s*([^()]+)\)/gi,
    "CASE WHEN ($1) > 0 THEN ($1) ELSE 0 END",
  );
  sqlText = sqlText.replace(/\bAS\s+NUMERIC\b/gi, "AS DECIMAL(18,2)");
  sqlText = sqlText.replace(/\bTRUE\b/gi, "1");
  sqlText = sqlText.replace(/\bFALSE\b/gi, "0");

  sqlText = translateLimit(sqlText);
  sqlText = translateReturning(sqlText);
  sqlText = quoteReservedTables(sqlText);
  sqlText = sqlText.replace(/\$(\d+)/g, (_, n) => `@p${n}`);

  return sqlText;
}

function normalizeRow(row) {
  if (!row) return row;
  const out = {};
  for (const [key, value] of Object.entries(row)) {
    const name = key || "count";
    out[name] = value;
    if (name !== name.toLowerCase()) {
      out[name.toLowerCase()] = value;
    }
  }
  return out;
}

/**
 * Vincula parâmetros ao request do mssql.
 * - Array  -> placeholders posicionais ($1, $2, ...) traduzidos para @p1, @p2, ...
 * - Objeto -> parâmetros nomeados (@nome, @company_id, ...) usados diretamente no SQL
 */
function bindParams(request, params) {
  if (Array.isArray(params)) {
    params.forEach((value, index) => {
      request.input(`p${index + 1}`, value === undefined ? null : value);
    });
    return;
  }
  if (params && typeof params === "object") {
    Object.entries(params).forEach(([name, value]) => {
      request.input(name, value === undefined ? null : value);
    });
  }
}

function isNamedParamSet(params) {
  return Boolean(params) && !Array.isArray(params) && typeof params === "object";
}

async function runRequest(request, text, params) {
  // SQL com parâmetros nomeados já é T-SQL válido: não passa pelo tradutor.
  const sqlText = isNamedParamSet(params) ? String(text || "") : translateSql(text);
  bindParams(request, params);
  const result = await request.query(sqlText);
  const rows = (result.recordset || []).map(normalizeRow);
  return { rows, rowCount: rows.length, recordset: result.recordset };
}

async function query(text, params = []) {
  const pool = await getPool();
  return runRequest(pool.request(), text, params);
}

/**
 * Executa várias operações dentro de UMA transação (atômico ou nada).
 * O callback recebe { query } com a MESMA API de db.query.
 *
 * Ex.: await transaction(async ({ query }) => { await query(...); await query(...); });
 */
async function transaction(work) {
  if (typeof work !== "function") {
    throw new Error("transaction(work) exige uma função de trabalho.");
  }
  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const scopedQuery = async (text, params = []) =>
      runRequest(new sql.Request(tx), text, params);
    const result = await work({ query: scopedQuery, tx });
    await tx.commit();
    return result;
  } catch (err) {
    try {
      await tx.rollback();
    } catch (rollbackError) {
      console.error(
        "Falha ao reverter transação:",
        rollbackError && rollbackError.message,
      );
    }
    throw err;
  }
}

async function exec(ddl) {
  try {
    const pool = await getPool();
    await pool.request().query(ddl);
  } catch (err) {
    console.error("? Erro ao executar query de estrutura:", err.message);
    throw err;
  }
}
/**
 * Boot do banco — apenas as duas responsabilidades permitidas:
 *   (a) aplicar migrations pendentes (database/migrations/NNN_*.sql);
 *   (b) executar seeds de bootstrap idempotentes.
 * O schema NÃO é criado aqui: ele vive nas migrations versionadas.
 */
const initDb = async () => {
  try {
    await getPool();

    await runMigrations({ query, exec, transaction });
    // Empresa + admin iniciais (só em banco sem usuários e com
    // DEFAULT_ADMIN_PASSWORD definida — ver seeds/defaultAdmin.js).
    // Sem isso, banco novo sobe sem ninguém capaz de logar.
    await defaultAdminSeed.run({ query });
    await bootstrapBoardSeed.run({ query });

    console.log("?? Banco inicializado: migrations versionadas + seeds de bootstrap.");
  } catch (err) {
    console.error("?? Erro durante a inicializacao do banco de dados:", err);
    throw err;
  }
};

async function closeDb() {
  if (!poolPromise) return;
  try {
    const pool = await poolPromise;
    await pool.close();
  } catch (err) {
    console.warn("?? Falha ao fechar o pool SQL:", err.message);
  } finally {
    poolPromise = null;
  }
}
module.exports = {
  sql,
  query,
  exec,
  transaction,
  initDb,
  closeDb,
  translateSql,
  isTransientConnectionError,
  get pool() {
    return poolPromise;
  },
};
