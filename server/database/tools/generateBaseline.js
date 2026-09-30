const fs = require("node:fs");
const path = require("node:path");

const DB_PATH = path.join(__dirname, "..", "..", "db.js");
const OUT_PATH = path.join(__dirname, "..", "migrations", "001_baseline_schema.sql");

const src = fs.readFileSync(DB_PATH, "utf8");

// Proteção: após a refatoração da baseline, o DDL deixou de viver em db.js.
// Rodar o gerador agora apagaria a baseline — aborta nesse caso.
if (!/createTable\s*\(\s*["'`]/.test(src)) {
  console.error(
    "ABORTADO: db.js não contém mais DDL imperativa (createTable).\n" +
      "A baseline 001_baseline_schema.sql já existe e é a fonte de verdade.\n" +
      "Novos objetos devem vir em uma nova migration NNN_*.sql.",
  );
  process.exit(1);
}

function skipWs(text, index) {
  let i = index;
  while (i < text.length && /\s/.test(text[i])) i += 1;
  return i;
}

function readString(text, index) {
  const quote = text[index];
  if (quote !== '"' && quote !== "'") return null;
  let i = index + 1;
  let value = "";
  while (i < text.length) {
    if (text[i] === "\\") {
      value += text[i + 1];
      i += 2;
      continue;
    }
    if (text[i] === quote) return { value, end: i + 1 };
    value += text[i];
    i += 1;
  }
  return null;
}

function readTemplate(text, index) {
  if (text[index] !== "`") return null;
  const end = text.indexOf("`", index + 1);
  if (end === -1) return null;
  return { value: text.slice(index + 1, end), end: end + 1 };
}

/** Localiza chamadas `fn(<lit>, <lit>...)` retornando arrays de argumentos. */
function collectCalls(fnName) {
  const calls = [];
  const pattern = new RegExp(`(?<![A-Za-z0-9_$.])${fnName}\\s*\\(`, "g");
  let match;
  while ((match = pattern.exec(src)) !== null) {
    let i = skipWs(src, match.index + match[0].length);
    const args = [];
    let done = false;
    while (!done) {
      const str = readString(src, i);
      const tpl = str ? null : readTemplate(src, i);
      const literal = str || tpl;
      if (literal) {
        args.push(literal.value);
        i = skipWs(src, literal.end);
        if (src[i] === ",") {
          const next = skipWs(src, i + 1);
          const nextLiteral =
            readString(src, next) || readTemplate(src, next);
          if (nextLiteral) {
            i = next;
            continue;
          }
        }
        done = true;
        continue;
      }
      // Não é literal (ex.: assinatura da função): descarta a chamada.
      args.length = 0;
      done = true;
    }
    if (args.length >= 2) calls.push(args);
  }
  return calls;
}

const tables = collectCalls("createTable");
const columns = collectCalls("ensureColumn");
const indexes = collectCalls("ensureIndex");
const drops = collectCalls("dropColumn");

const createdTables = new Set(
  tables.map(([name]) => String(name).replace(/[[\]]/g, "")),
);

const out = [];
out.push("-- ============================================================");
out.push("-- 001_baseline_schema.sql — BASELINE (gerado de server/db.js)");
out.push("--");
out.push("-- Representa o schema completo que o boot anterior (initDb)");
out.push("-- criava de forma imperativa. Tudo idempotente: pode ser");
out.push("-- aplicado em banco vazio E em banco existente sem erro.");
out.push("-- Banco oficial: SQL Server (T-SQL) via driver `mssql`.");
out.push("-- ============================================================");
out.push("");

out.push("-- ------------------------------------------------------------");
out.push("-- 1. Tabelas (criação apenas se não existir)");
out.push("-- ------------------------------------------------------------");
tables.forEach(([name, ddl]) => {
  const bare = String(name).replace(/[[\]]/g, "");
  const body = String(ddl).replace(/;\s*$/, "").trim();
  out.push("");
  out.push(`IF OBJECT_ID(N'dbo.${bare}', N'U') IS NULL`);
  out.push("BEGIN");
  out.push(
    body
      .split("\n")
      .map((line) => (line.trim() ? `  ${line}` : line))
      .join("\n"),
  );
  out.push("END;");
});

out.push("");
out.push("-- ------------------------------------------------------------");
out.push("-- 2. Colunas adicionadas em bases existentes (legado do boot)");
out.push("-- ------------------------------------------------------------");
const missingTables = [];
columns.forEach(([table, column, definition]) => {
  const bare = String(table).replace(/[[\]]/g, "");
  if (!createdTables.has(bare)) missingTables.push(`${bare}.${column}`);
  out.push("");
  out.push(`IF COL_LENGTH(N'${bare}', N'${column}') IS NULL`);
  out.push("BEGIN");
  out.push(`  ALTER TABLE [${bare}] ADD ${column} ${String(definition).trim()};`);
  out.push("END;");
});

out.push("");
out.push("-- ------------------------------------------------------------");
out.push("-- 3. Índices (apenas se não existirem)");
out.push("-- ------------------------------------------------------------");
indexes.forEach(([name, ddl]) => {
  const clean = String(ddl).replace(/;\s*$/, "").replace(/^\s+|\s+$/g, "");
  out.push("");
  out.push(`IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'${name}')`);
  out.push("BEGIN");
  out.push(`  ${clean};`);
  out.push("END;");
});

out.push("");
out.push("-- ------------------------------------------------------------");
out.push("-- 4. Correção de dados idempotente (histórico do boot)");
out.push("-- ------------------------------------------------------------");
out.push(
  "UPDATE users SET role = 'ADMIN', is_admin = 1 WHERE id = 1 OR role = 'admin';",
);
out.push("");

fs.writeFileSync(OUT_PATH, `${out.join("\n")}\n`, "utf8");
console.log(`Gerado: ${OUT_PATH}`);
console.log(
  `  tabelas=${tables.length} colunas=${columns.length} indices=${indexes.length} drops=${drops.length}`,
);
if (missingTables.length) {
  console.warn(
    `  ATENCAO: ensureColumn referencia tabela fora da baseline: ${missingTables.join(", ")}`,
  );
}

