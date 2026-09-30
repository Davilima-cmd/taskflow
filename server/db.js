const sql = require("mssql");
require("dotenv").config();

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
        requestTimeout: 30000,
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
    requestTimeout: 30000,
  };
}

let poolPromise = null;

function getPool() {
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool(buildConfig())
      .connect()
      .then((pool) => {
        console.log("?? Azure SQL / SQL Server conectado com sucesso.");
        pool.on("error", (err) => {
          console.error("? Erro inesperado no pool do SQL Server:", err);
        });
        return pool;
      })
      .catch((err) => {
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
async function tableExists(name) {
  const result = await query(
    `SELECT 1 AS found FROM sys.tables WHERE name = $1`,
    [name],
  );
  return result.rows.length > 0;
}

async function ensureColumn(table, column, definition) {
  const bareTable = String(table).replace(/[[\]]/g, "");
  const quotedTable = table.includes("[") ? table : `[${bareTable}]`;
  const result = await query(
    `SELECT 1 AS found FROM sys.columns WHERE object_id = OBJECT_ID($1) AND name = $2`,
    [bareTable, column],
  );
  if (result.rows.length === 0) {
    await exec(`ALTER TABLE ${quotedTable} ADD ${column} ${definition}`);
  }
}
async function applyMigrations() {
  try {
    await ensureColumn("users", "color", `VARCHAR(50) DEFAULT '#6366f1'`);
    await ensureColumn("users", "is_admin", `BIT DEFAULT 0`);
    await ensureColumn("users", "is_suspended", `BIT DEFAULT 0`);
    await ensureColumn(
      "users",
      "limit_date",
      `VARCHAR(50) DEFAULT '2999-12-31'`,
    );
    await ensureColumn("users", "updated_at", `DATETIME DEFAULT GETDATE()`);
    await ensureColumn("users", "role", `VARCHAR(50) DEFAULT 'VENDEDOR'`);
    await ensureColumn("users", "password", `NVARCHAR(255) NULL`);
    await ensureColumn("users", "password_hash", `NVARCHAR(255) NULL`);
    await ensureColumn("users", "company_id", `INT NULL`);
    await ensureColumn("users", "avatar_url", `NVARCHAR(MAX) NULL`);
    await ensureColumn("users", "phone", `VARCHAR(20) NULL`);
    await ensureColumn("users", "is_active", `BIT DEFAULT 1`);
    await ensureColumn("users", "email_verified", `BIT DEFAULT 0`);
    await ensureColumn("users", "deleted_at", `DATETIME NULL`);

    await query(
      `UPDATE users SET role = 'ADMIN', is_admin = 1 WHERE id = 1 OR role = 'admin'`,
    );

    await ensureColumn("tasks", "priority", `VARCHAR(50) DEFAULT 'normal'`);
    await ensureColumn("tasks", "deleted_at", `DATETIME NULL`);
    await ensureColumn("tasks", "company_id", `INT NULL`);
    await ensureColumn("tasks", "product_id", `INT NULL`);
    await ensureColumn("tasks", "updated_at", `DATETIME DEFAULT GETDATE()`);

    await ensureColumn("products", "description", `NVARCHAR(MAX) DEFAULT ''`);
    await ensureColumn("products", "cascas", `INT DEFAULT 1`);
    await ensureColumn("products", "image_url", `NVARCHAR(MAX) NULL`);
    await ensureColumn("products", "created_at", `DATETIME DEFAULT GETDATE()`);
    await ensureColumn("products", "updated_at", `DATETIME DEFAULT GETDATE()`);
    await ensureColumn("products", "deleted_at", `DATETIME NULL`);
    await ensureColumn("products", "company_id", `INT NULL`);
    await ensureColumn("products", "category", `VARCHAR(100) NULL`);
    await ensureColumn("products", "sku", `VARCHAR(100) NULL`);
    await ensureColumn("products", "unidade", `VARCHAR(20) DEFAULT 'UN'`);
    await ensureColumn("products", "preco_custo", `DECIMAL(18, 2) DEFAULT 0`);
    await ensureColumn("products", "preco_venda", `DECIMAL(18, 2) DEFAULT 0`);
    await ensureColumn(
      "products",
      "estoque_minimo",
      `DECIMAL(18, 2) DEFAULT 0`,
    );
    await ensureColumn("products", "status", `VARCHAR(50) DEFAULT 'ativo'`);
    await ensureColumn("products", "observacoes", `NVARCHAR(MAX) NULL`);
    await ensureColumn("products", "tenant_id", `INT NULL`);
    await ensureColumn("products", "grupo_produto_id", `INT NULL`);
    await ensureColumn("[columns]", "company_id", `INT NULL`);

    // ?? M?DULO ERP: Pedidos ?????????????????????????????????????????????
    await ensureColumn("tasks", "customer_id", `INT NULL`);
    await ensureColumn("tasks", "seller_id", `INT NULL`);
    await ensureColumn("tasks", "source", `VARCHAR(50) DEFAULT 'interno'`);
    await ensureColumn("tasks", "paid_at", `DATETIME NULL`);

    // ?? M?DULO ERP: Financeiro ??????????????????????????????????????????
    await ensureColumn("financial_records", "category", `VARCHAR(100) NULL`);
    await ensureColumn(
      "financial_records",
      "reference_type",
      `VARCHAR(50) NULL`,
    );
    await ensureColumn("financial_records", "reference_id", `INT NULL`);
    await ensureColumn("financial_records", "paid_at", `DATETIME NULL`);
    await ensureColumn("financial_records", "company_id", `INT NULL`);
    await ensureColumn("financial_records", "deleted_at", `DATETIME NULL`);
    await ensureColumn("customers", "deleted_at", `DATETIME NULL`);
    await ensureColumn("sellers", "deleted_at", `DATETIME NULL`);
    await ensureColumn("companies", "deleted_at", `DATETIME NULL`);

    // ?? MODULO ESTOQUE: rastreabilidade completa do movimento ?????
    await ensureColumn("movimentos_estoque", "quantidade_anterior", `DECIMAL(18,2) NULL`);
    await ensureColumn("movimentos_estoque", "quantidade_posterior", `DECIMAL(18,2) NULL`);
    await ensureColumn("movimentos_estoque", "reservado_anterior", `DECIMAL(18,2) NULL`);
    await ensureColumn("movimentos_estoque", "reservado_posterior", `DECIMAL(18,2) NULL`);
    await ensureColumn("movimentos_estoque", "usuario_id", `INT NULL`);
    await ensureColumn("movimentos_estoque", "observacao", `NVARCHAR(MAX) NULL`);
    await ensureColumn("movimentos_estoque", "armazem_destino_id", `INT NULL`);

    console.log("? Migraciones de seguridad y m?dulos ERP aplicadas.");
  } catch (err) {
    console.warn("?? Nota de migraci?n:", err.message);
  }
}
async function ensureIndex(indexName, ddl) {
  const result = await query(
    `SELECT 1 AS found FROM sys.indexes WHERE name = $1`,
    [indexName],
  );
  if (result.rows.length === 0) {
    await exec(ddl);
  }
}

async function createTable(name, bodySql) {
  const exists = await tableExists(name);
  if (exists) {
    return; // Tabela ja existe: evita conflitos de chave estrangeira ao reiniciar
  }

  const bareTable = String(name).replace(/[[\]]/g, "");
  const ddl = `
    IF OBJECT_ID(N'dbo.${bareTable}', N'U') IS NULL
    BEGIN
      ${bodySql.replace(/;\s*$/, "")};
    END
  `;
  await exec(ddl);
}

async function dropColumn(table, column) {
  const bareTable = String(table).replace(/[[\]]/g, "");
  const quotedTable = table.includes("[") ? table : `[${bareTable}]`;
  const result = await query(
    `SELECT 1 AS found FROM sys.columns WHERE object_id = OBJECT_ID($1) AND name = $2`,
    [bareTable, column],
  );
  if (result.rows.length > 0) {
    await exec(`ALTER TABLE ${quotedTable} DROP COLUMN ${column}`);
  }
}
const initDb = async () => {
  try {
    await getPool();

    await createTable(
      "companies",
      `CREATE TABLE companies (
        id INT IDENTITY(1,1) PRIMARY KEY,
        trade_name VARCHAR(255) NOT NULL,
        legal_name VARCHAR(255) NOT NULL,
        cnpj VARCHAR(20) NOT NULL,
        email VARCHAR(255) NOT NULL,
        phone VARCHAR(20) NULL,
        whatsapp VARCHAR(20) NULL,
        state_registration VARCHAR(50) NULL,
        municipal_registration VARCHAR(50) NULL,
        zip_code VARCHAR(8) NULL,
        street VARCHAR(255) NULL,
        number VARCHAR(20) NULL,
        district VARCHAR(100) NULL,
        city VARCHAR(100) NULL,
        state VARCHAR(2) NULL,
        country VARCHAR(50) DEFAULT 'Brasil',
        logo_url NVARCHAR(MAX) NULL,
        primary_color VARCHAR(7) NULL,
        secondary_color VARCHAR(7) NULL,
        [plan] VARCHAR(50) NOT NULL DEFAULT 'FREE',
        status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE(),
        deleted_at DATETIME NULL
      )`,
    );

    await createTable(
      "users",
      `CREATE TABLE users (
        id INT IDENTITY(1,1) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        password NVARCHAR(255) NULL,
        password_hash NVARCHAR(255) NULL,
        color VARCHAR(50) DEFAULT '#6366f1',
        role VARCHAR(50) DEFAULT 'VENDEDOR',
        is_admin BIT DEFAULT 0,
        is_suspended BIT DEFAULT 0,
        limit_date VARCHAR(50) DEFAULT '2999-12-31',
        company_id INT NULL,
        avatar_url NVARCHAR(MAX) NULL,
        phone VARCHAR(20) NULL,
        is_active BIT DEFAULT 1,
        email_verified BIT DEFAULT 0,
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE(),
        deleted_at DATETIME NULL
      )`,
    );

    await createTable(
      "boards",
      `CREATE TABLE boards (
        id INT IDENTITY(1,1) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        company_id INT NULL,
        created_at DATETIME DEFAULT GETDATE()
      )`,
    );

    await createTable(
      "columns",
      `CREATE TABLE [columns] (
        id INT IDENTITY(1,1) PRIMARY KEY,
        board_id INT NOT NULL,
        name VARCHAR(255) NOT NULL,
        position INT NOT NULL,
        company_id INT NULL,
        CONSTRAINT FK_columns_board FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE CASCADE
      )`,
    );

    await createTable(
      "products",
      `CREATE TABLE products (
        id INT IDENTITY(1,1) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        description NVARCHAR(MAX) DEFAULT '',
        price DECIMAL(10, 2) NOT NULL DEFAULT 0,
        category VARCHAR(100) NULL,
        cascas INT DEFAULT 1,
        image_url NVARCHAR(MAX) NULL,
        company_id INT NULL,
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE(),
        deleted_at DATETIME NULL
      )`,
    );

    await createTable(
      "tasks",
      `CREATE TABLE tasks (
        id INT IDENTITY(1,1) PRIMARY KEY,
        board_id INT NOT NULL,
        column_id INT NOT NULL,
        title VARCHAR(255) NOT NULL,
        description NVARCHAR(MAX) DEFAULT '',
        priority VARCHAR(50) DEFAULT 'normal',
        due_date VARCHAR(100) NULL,
        assignee_id INT NULL,
        position INT NOT NULL,
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE(),
        deleted_at DATETIME NULL,
        company_id INT NULL,
        product_id INT NULL,
        cliente VARCHAR(255) DEFAULT '',
        sabor VARCHAR(255) DEFAULT 'Outro',
        tamanho VARCHAR(100) DEFAULT '',
        tipo_casca VARCHAR(100) DEFAULT 'Preto',
        qtd_casca INT DEFAULT 1,
        quantidade INT DEFAULT 1,
        valor_unitario DECIMAL(10, 2) DEFAULT 0,
        valor_total DECIMAL(10, 2) DEFAULT 0,
        status_pagamento VARCHAR(100) DEFAULT 'Pendente',
        forma_pagamento VARCHAR(100) DEFAULT '',
        vendedor VARCHAR(255) DEFAULT '',
        customer_id INT NULL,
        seller_id INT NULL,
        source VARCHAR(50) DEFAULT 'interno',
        paid_at DATETIME NULL,
        CONSTRAINT FK_tasks_board FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE CASCADE,
        CONSTRAINT FK_tasks_column FOREIGN KEY (column_id) REFERENCES [columns](id)
      )`,
    );

    await createTable(
      "subtasks",
      `CREATE TABLE subtasks (
        id INT IDENTITY(1,1) PRIMARY KEY,
        task_id INT NOT NULL,
        title VARCHAR(255) NOT NULL,
        is_completed BIT DEFAULT 0,
        position INT NOT NULL,
        created_at DATETIME DEFAULT GETDATE(),
        CONSTRAINT FK_subtasks_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
      )`,
    );

    await createTable(
      "task_activities",
      `CREATE TABLE task_activities (
        id INT IDENTITY(1,1) PRIMARY KEY,
        task_id INT NOT NULL,
        user_id INT NULL,
        action_text NVARCHAR(MAX) NOT NULL,
        created_at DATETIME DEFAULT GETDATE(),
        CONSTRAINT FK_task_activities_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
      )`,
    );

    await createTable(
      "messages",
      `CREATE TABLE messages (
        id INT IDENTITY(1,1) PRIMARY KEY,
        channel VARCHAR(100) NOT NULL DEFAULT 'geral',
        user_id INT NOT NULL,
        company_id INT NULL,
        content NVARCHAR(MAX) NOT NULL,
        created_at DATETIME DEFAULT GETDATE()
      )`,
    );
    await ensureColumn("messages", "company_id", "INT NULL");

    await createTable(
      "financial_records",
      `CREATE TABLE financial_records (
        id INT IDENTITY(1,1) PRIMARY KEY,
        type VARCHAR(50) NOT NULL,
        amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
        status VARCHAR(50) NULL,
        description NVARCHAR(MAX) NULL,
        payment_method VARCHAR(100) NULL,
        task_id INT NULL,
        due_date DATETIME NULL,
        category VARCHAR(100) NULL,
        reference_type VARCHAR(50) NULL,
        reference_id INT NULL,
        paid_at DATETIME NULL,
        company_id INT NULL,
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE(),
        deleted_at DATETIME NULL
      )`,
    );

    await createTable(
      "compras",
      `CREATE TABLE compras (
        id INT IDENTITY(1,1) PRIMARY KEY,
        company_id INT NULL,
        fornecedor_id INT NULL,
        numero VARCHAR(100) NULL,
        valor_total DECIMAL(18, 2) DEFAULT 0,
        status VARCHAR(50) DEFAULT 'PENDENTE',
        data_pedido DATETIME NULL,
        data_recebimento DATETIME NULL,
        observacoes NVARCHAR(MAX) NULL,
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE(),
        deleted_at DATETIME NULL
      )`,
    );

    await createTable(
      "categories",
      `CREATE TABLE categories (
        id INT IDENTITY(1,1) PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        company_id INT NULL,
        created_at DATETIME DEFAULT GETDATE()
      )`,
    );

    await createTable(
      "grupos_cliente",
      `CREATE TABLE grupos_cliente (
        id INT IDENTITY(1,1) PRIMARY KEY,
        tenant_id INT NULL,
        company_id INT NULL,
        nome VARCHAR(255) NOT NULL,
        descricao NVARCHAR(MAX) NULL,
        status VARCHAR(50) DEFAULT 'ativo',
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE(),
        deleted_at DATETIME NULL
      )`,
    );

    await createTable(
      "grupos_fornecedor",
      `CREATE TABLE grupos_fornecedor (
        id INT IDENTITY(1,1) PRIMARY KEY,
        tenant_id INT NULL,
        company_id INT NULL,
        nome VARCHAR(255) NOT NULL,
        descricao NVARCHAR(MAX) NULL,
        status VARCHAR(50) DEFAULT 'ativo',
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE(),
        deleted_at DATETIME NULL
      )`,
    );

    await createTable(
      "grupos_colaborador",
      `CREATE TABLE grupos_colaborador (
        id INT IDENTITY(1,1) PRIMARY KEY,
        tenant_id INT NULL,
        company_id INT NULL,
        nome VARCHAR(255) NOT NULL,
        descricao NVARCHAR(MAX) NULL,
        status VARCHAR(50) DEFAULT 'ativo',
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE(),
        deleted_at DATETIME NULL
      )`,
    );

    await createTable(
      "clientes",
      `CREATE TABLE clientes (
        id INT IDENTITY(1,1) PRIMARY KEY,
        tenant_id INT NULL,
        company_id INT NULL,
        codigo VARCHAR(50) NULL,
        grupo_cliente_id INT NULL,
        nome VARCHAR(255) NOT NULL,
        email VARCHAR(255) NULL,
        telefone VARCHAR(50) NULL,
        documento VARCHAR(50) NULL,
        endereco NVARCHAR(MAX) NULL,
        observacoes NVARCHAR(MAX) NULL,
        status VARCHAR(50) DEFAULT 'ativo',
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE(),
        deleted_at DATETIME NULL
      )`,
    );

    await createTable(
      "fornecedores",
      `CREATE TABLE fornecedores (
        id INT IDENTITY(1,1) PRIMARY KEY,
        tenant_id INT NULL,
        company_id INT NULL,
        codigo VARCHAR(50) NULL,
        grupo_fornecedor_id INT NULL,
        nome VARCHAR(255) NOT NULL,
        email VARCHAR(255) NULL,
        telefone VARCHAR(50) NULL,
        documento VARCHAR(50) NULL,
        endereco NVARCHAR(MAX) NULL,
        observacoes NVARCHAR(MAX) NULL,
        status VARCHAR(50) DEFAULT 'ativo',
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE(),
        deleted_at DATETIME NULL
      )`,
    );

    await createTable(
      "colaboradores",
      `CREATE TABLE colaboradores (
        id INT IDENTITY(1,1) PRIMARY KEY,
        tenant_id INT NULL,
        company_id INT NULL,
        codigo VARCHAR(50) NULL,
        grupo_colaborador_id INT NULL,
        nome VARCHAR(255) NOT NULL,
        cargo VARCHAR(255) NULL,
        email VARCHAR(255) NULL,
        telefone VARCHAR(50) NULL,
        usuario_id INT NULL,
        status VARCHAR(50) DEFAULT 'ativo',
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE(),
        deleted_at DATETIME NULL
      )`,
    );

    await createTable(
      "armazens",
      `CREATE TABLE armazens (
        id INT IDENTITY(1,1) PRIMARY KEY,
        company_id INT NULL,
        nome VARCHAR(255) NOT NULL,
        endereco NVARCHAR(MAX) NULL,
        observacoes NVARCHAR(MAX) NULL,
        status VARCHAR(50) DEFAULT 'ativo',
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE(),
        deleted_at DATETIME NULL
      )`,
    );

    await createTable(
      "saldos_estoque",
      `CREATE TABLE saldos_estoque (
        id INT IDENTITY(1,1) PRIMARY KEY,
        company_id INT NULL,
        product_id INT NOT NULL,
        quantity DECIMAL(18, 2) DEFAULT 0,
        reserved_quantity DECIMAL(18, 2) DEFAULT 0,
        available_quantity DECIMAL(18, 2) DEFAULT 0,
        min_stock DECIMAL(18, 2) DEFAULT 0,
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE(),
        deleted_at DATETIME NULL,
        CONSTRAINT FK_saldos_estoque_product FOREIGN KEY (product_id) REFERENCES products(id)
      )`,
    );

    await createTable(
      "movimentos_estoque",
      `CREATE TABLE movimentos_estoque (
        id INT IDENTITY(1,1) PRIMARY KEY,
        company_id INT NULL,
        product_id INT NOT NULL,
        armazem_id INT NULL,
        tipo VARCHAR(50) DEFAULT 'entrada',
        quantidade DECIMAL(18, 2) DEFAULT 0,
        custo_unitario DECIMAL(18, 2) DEFAULT 0,
        origem_tipo VARCHAR(50) DEFAULT 'manual',
        origem_id INT NULL,
        documento_id INT NULL,
        data DATETIME DEFAULT GETDATE(),
        created_at DATETIME DEFAULT GETDATE(),
        CONSTRAINT FK_movimentos_estoque_product FOREIGN KEY (product_id) REFERENCES products(id)
      )`,
    );

    await createTable(
      "customers",
      `CREATE TABLE customers (
        id INT IDENTITY(1,1) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        phone VARCHAR(30) NULL,
        email VARCHAR(255) NULL,
        notes NVARCHAR(MAX) NULL,
        company_id INT NULL,
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE(),
        deleted_at DATETIME NULL
      )`,
    );

    await createTable(
      "sellers",
      `CREATE TABLE sellers (
        id INT IDENTITY(1,1) PRIMARY KEY,
        user_id INT NULL,
        name VARCHAR(255) NOT NULL,
        phone VARCHAR(30) NULL,
        email VARCHAR(255) NULL,
        commission_rate DECIMAL(5, 2) DEFAULT 0,
        is_active BIT DEFAULT 1,
        company_id INT NULL,
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE(),
        deleted_at DATETIME NULL
      )`,
    );

    await createTable(
      "order_items",
      `CREATE TABLE order_items (
        id INT IDENTITY(1,1) PRIMARY KEY,
        task_id INT NOT NULL,
        product_id INT NULL,
        product_name VARCHAR(255) NOT NULL,
        quantity INT NOT NULL DEFAULT 1,
        price DECIMAL(10, 2) NOT NULL DEFAULT 0,
        subtotal DECIMAL(10, 2) NOT NULL DEFAULT 0,
        company_id INT NULL,
        created_at DATETIME DEFAULT GETDATE(),
        CONSTRAINT FK_order_items_task FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
      )`,
    );

    await createTable(
      "payment_receipts",
      `CREATE TABLE payment_receipts (
        id INT IDENTITY(1,1) PRIMARY KEY,
        order_id INT NOT NULL,
        customer_name VARCHAR(255) NULL,
        image_url NVARCHAR(MAX) NULL,
        status VARCHAR(50) DEFAULT 'PENDENTE',
        validated_by INT NULL,
        validated_at DATETIME NULL,
        company_id INT NULL,
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE(),
        CONSTRAINT FK_payment_receipts_order FOREIGN KEY (order_id) REFERENCES tasks(id) ON DELETE CASCADE
      )`,
    );

    await createTable(
      "settings",
      `CREATE TABLE settings (
        id INT IDENTITY(1,1) PRIMARY KEY,
        [key] VARCHAR(100) NOT NULL,
        [value] NVARCHAR(MAX) NULL,
        company_id INT NULL,
        updated_at DATETIME DEFAULT GETDATE()
      )`,
    );

    // ------------------------------------------------------------------
    // MODULO INTEGRACAO - base polimorfica (grupos) + especializacoes
    // ------------------------------------------------------------------
    await createTable(
      "grupos",
      `CREATE TABLE grupos (
        id INT IDENTITY(1,1) PRIMARY KEY,
        tipo VARCHAR(50) NOT NULL,
        nome VARCHAR(255) NOT NULL,
        company_id INT NOT NULL,
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE(),
        deleted_at DATETIME NULL,
        CONSTRAINT FK_grupos_company FOREIGN KEY (company_id) REFERENCES companies(id)
      )`,
    );
    await ensureIndex(
      "uq_grupos_nome_company_tipo",
      `CREATE UNIQUE INDEX uq_grupos_nome_company_tipo ON grupos(nome, company_id, tipo) WHERE deleted_at IS NULL`,
    );
    await ensureIndex(
      "idx_grupos_company_tipo_deleted",
      `CREATE INDEX idx_grupos_company_tipo_deleted ON grupos(company_id, tipo, deleted_at)`,
    );

    await createTable(
      "grupo_fornecedor",
      `CREATE TABLE grupo_fornecedor (
        id INT IDENTITY(1,1) PRIMARY KEY,
        grupo_id INT NOT NULL,
        cnpj VARCHAR(20) NULL,
        contato_principal VARCHAR(255) NULL,
        categoria VARCHAR(100) NULL,
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE(),
        CONSTRAINT FK_grupo_fornecedor_grupo FOREIGN KEY (grupo_id) REFERENCES grupos(id) ON DELETE CASCADE
      )`,
    );
    await ensureIndex(
      "idx_grupo_fornecedor_cnpj",
      `CREATE INDEX idx_grupo_fornecedor_cnpj ON grupo_fornecedor(cnpj)`,
    );

    // ------------------------------------------------------------------
    // MODULO AUDITORIA - trilha imutavel de acoes criticas
    // ------------------------------------------------------------------
    await createTable(
      "audit_logs",
      `CREATE TABLE audit_logs (
        id BIGINT IDENTITY(1,1) PRIMARY KEY,
        company_id INT NULL,
        user_id INT NULL,
        user_name VARCHAR(255) NULL,
        action VARCHAR(50) NOT NULL,
        entity VARCHAR(120) NOT NULL,
        entity_id VARCHAR(100) NULL,
        module VARCHAR(60) NULL,
        old_values NVARCHAR(MAX) NULL,
        new_values NVARCHAR(MAX) NULL,
        ip VARCHAR(64) NULL,
        user_agent NVARCHAR(400) NULL,
        correlation_id VARCHAR(64) NULL,
        created_at DATETIME DEFAULT GETDATE()
      )`,
    );
    await ensureIndex(
      "idx_audit_logs_company_created",
      `CREATE INDEX idx_audit_logs_company_created ON audit_logs(company_id, created_at DESC)`,
    );
    await ensureIndex(
      "idx_audit_logs_entity",
      `CREATE INDEX idx_audit_logs_entity ON audit_logs(entity, entity_id)`,
    );
    await ensureIndex(
      "idx_audit_logs_user",
      `CREATE INDEX idx_audit_logs_user ON audit_logs(user_id, created_at DESC)`,
    );

    // ------------------------------------------------------------------
    // MODULO NOTIFICACOES - leitura/dispensa por usuario
    // ------------------------------------------------------------------
    await createTable(
      "notification_ack",
      `CREATE TABLE notification_ack (
        id INT IDENTITY(1,1) PRIMARY KEY,
        company_id INT NOT NULL,
        user_id INT NOT NULL,
        notification_key VARCHAR(200) NOT NULL,
        read_at DATETIME DEFAULT GETDATE()
      )`,
    );
    await ensureIndex(
      "uq_notification_ack",
      `CREATE UNIQUE INDEX uq_notification_ack ON notification_ack(company_id, user_id, notification_key)`,
    );

    // ?? Migraciones AL FINAL: todas las tablas del ERP ya existen
    await applyMigrations();

    const boardCheck = await query("SELECT COUNT(*) AS total FROM boards");
    if (parseInt(boardCheck.rows[0].total, 10) === 0) {
      const boardRes = await query(
        "INSERT INTO boards (name) VALUES ($1) RETURNING id",
        ["RED'ELICIAS"],
      );
      const boardId = boardRes.rows[0].id;

      const cols = [
        "PENDENTE",
        "EM PRODU??O",
        "FINALIZADO",
        "EMBALANDO",
        "SEPARADO",
        "ENTREGA",
        "CONCLU?DO",
      ];
      for (let i = 0; i < cols.length; i++) {
        await query(
          "INSERT INTO [columns] (board_id, name, position) VALUES ($1, $2, $3)",
          [boardId, cols[i], i],
        );
      }
      console.log("? Quadro inicial RED'ELICIAS criado.");    }

    console.log("? Banco de dados inicializado com sucesso!");
  } catch (err) {
    console.error("? Erro durante a inicializa??o do banco de dados:", err);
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
  get pool() {
    return poolPromise;
  },
};
