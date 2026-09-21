const sql = require("mssql");
require("dotenv").config();

<<<<<<< HEAD
function buildConfig() {
  const encrypt =
    String(process.env.DB_ENCRYPT || "true").toLowerCase() !== "false";
  const trustServerCertificate = process.env.DB_TRUST_CERT === "true";
  if (trustServerCertificate && process.env.NODE_ENV === "production") {
    throw new Error(
      "DB_TRUST_CERT=true não é permitido em produção; valide o certificado do SQL Server.",
    );
=======
// Force o retorno de NUMERIC/DECIMAL (OID 1700) e INT8 (OID 20) como números nativos JS
types.setTypeParser(1700, (val) => (val === null ? 0 : parseFloat(val)));
types.setTypeParser(20, (val) => (val === null ? 0 : parseInt(val, 10)));

// Configuração de Conexão (Suporta Supabase/Render/Nuvem via DATABASE_URL ou Local)
const connectionString = process.env.DATABASE_URL;

const poolConfig = connectionString
  ? {
      connectionString,
      ssl: { rejectUnauthorized: false } // Necessário para o Supabase e Render
    }
  : {
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 5432,
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD, // Removida senha hardcoded por segurança
      database: process.env.DB_NAME || 'taskflow',
      ssl: false
    };

const pool = new Pool(poolConfig);

const db = {
  query: (text, params) => pool.query(text, params),

  exec: async (sql) => {
    try {
      await pool.query(sql);
    } catch (err) {
      console.error('❌ Erro ao executar query de estrutura:', err);
      throw err;
    }
  },

  pool
};

const applyMigrations = async () => {
  try {
    // Migrações de Usuários
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS color VARCHAR(50) DEFAULT '#6366f1';`);
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT FALSE;`);
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_suspended BOOLEAN DEFAULT FALSE;`);
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS limit_date VARCHAR(50) DEFAULT '2999-12-31';`);
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;`);
    await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(50) DEFAULT 'VENDEDOR';`);

    await db.query(`UPDATE users SET role = 'ADMIN', is_admin = TRUE WHERE id = 1 OR role = 'admin';`);

    // Migrações de Tarefas
    await db.query(`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS priority VARCHAR(50) DEFAULT 'normal';`);

    // Migrações de Produtos
    await db.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '';`);
    await db.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS cascas INTEGER DEFAULT 1;`);
    await db.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS image_url TEXT;`);
    await db.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;`);
    await db.query(`ALTER TABLE products ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;`);

    console.log('✓ Migrações de segurança e produtos aplicadas.');
  } catch (err) {
    console.log('ℹ️ Nota de migração:', err.message);
>>>>>>> 902685b7f0ef7f67ecbceb3085921c6faa04f49c
  }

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

async function query(text, params = []) {
  const pool = await getPool();
  const sqlText = translateSql(text);
  const request = pool.request();

  (params || []).forEach((value, index) => {
    request.input(`p${index + 1}`, value === undefined ? null : value);
  });

  const result = await request.query(sqlText);
  const rows = (result.recordset || []).map(normalizeRow);
  return { rows, rowCount: rows.length, recordset: result.recordset };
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

    console.log("? Migraciones de seguridad y m?dulos ERP aplicadas.");
  } catch (err) {
    console.warn("?? Nota de migraci?n:", err.message);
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

<<<<<<< HEAD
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
      console.log("? Quadro inicial RED'ELICIAS criado.");
=======
    // Inicialização do Quadro Padrão se o banco estiver vazio
    const boardCheck = await pool.query('SELECT COUNT(*) FROM boards');
    if (parseInt(boardCheck.rows[0].count, 10) === 0) {
      const boardRes = await pool.query("INSERT INTO boards (name) VALUES ('RED''ELICIAS') RETURNING id");
      const boardId = boardRes.rows[0].id;

      const cols = ['PENDENTE', 'EM PRODUÇÃO', 'FINALIZADO', 'EMBALANDO', 'SEPARADO', 'ENTREGA', 'CONCLUÍDO'];
      
      // Otimização: Inserção em paralelo para reduzir latência de rede na nuvem
      await Promise.all(
        cols.map((colName, index) =>
          pool.query('INSERT INTO columns (board_id, name, position) VALUES ($1, $2, $3)', [boardId, colName, index])
        )
      );

      console.log('⚡ Banco de dados inicializado com sucesso!');
>>>>>>> 902685b7f0ef7f67ecbceb3085921c6faa04f49c
    }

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
  initDb,
  closeDb,
  translateSql,
  get pool() {
    return poolPromise;
  },
};
