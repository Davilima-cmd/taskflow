/**
 * Runner oficial de migrations do produto — SQL Server (T-SQL).
 *
 * Regras:
 * - Arquivos: `server/database/migrations/NNN_descricao.sql` (top-level apenas;
 *   a subpasta `legacy/` é histórico e nunca é executada).
 * - Sequenciais e numerados: ordem = prefixo numérico do nome.
 * - Idempotência em duas camadas:
 *     (a) `schema_migrations` impede reexecução;
 *     (b) cada arquivo também é idempotente por si (guards IF NOT EXISTS),
 *         o que permite reaplicar a baseline em banco já existente.
 * - Cada migration roda em UMA transação: ou aplica tudo, ou nada.
 * - Checksum SHA-256 é registrado; arquivo alterado depois de aplicado gera
 *   apenas aviso (nunca bloqueia o boot).
 * - Nenhum DROP destrutivo: apenas CREATE/ALTER ADD, em transação.
 *
 * Uso automático: `initDb()` (server/db.js).
 * Uso manual:    node server/database/runMigrations.js [--dry-run]
 */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const os = require("node:os");

const MIGRATIONS_DIR = path.join(__dirname, "migrations");

const CONTROL_TABLE_DDL = `
IF OBJECT_ID(N'dbo.schema_migrations', N'U') IS NULL
BEGIN
  CREATE TABLE schema_migrations (
    id INT IDENTITY(1,1) PRIMARY KEY,
    migration_name VARCHAR(255) NOT NULL CONSTRAINT uq_schema_migrations_name UNIQUE,
    checksum CHAR(64) NULL,
    applied_at DATETIME NOT NULL DEFAULT GETDATE(),
    duration_ms INT NULL,
    applied_by VARCHAR(200) NULL
  );
  PRINT 'schema_migrations criada';
END`;

/** Separa um script em batches (suporta separadores `GO` de sqlcmd/SSMS). */
function splitBatches(script) {
  const lines = String(script || "").split(/\r?\n/);
  const batches = [];
  let current = [];
  for (const line of lines) {
    if (/^\s*GO\s*;?\s*$/i.test(line)) {
      const text = current.join("\n").trim();
      if (text) batches.push(text);
      current = [];
      continue;
    }
    current.push(line);
  }
  const text = current.join("\n").trim();
  if (text) batches.push(text);
  return batches;
}

function checksumOf(script) {
  return crypto
    .createHash("sha256")
    .update(String(script || ""), "utf8")
    .digest("hex");
}

/** Lista os arquivos de migration em ordem numérica. */
function listMigrationFiles(dir = MIGRATIONS_DIR) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((file) => /^\d+.*\.sql$/i.test(file))
    .filter((file) => fs.statSync(path.join(dir, file)).isFile())
    .sort((a, b) => {
      const numA = Number.parseInt(a, 10);
      const numB = Number.parseInt(b, 10);
      if (numA !== numB) return numA - numB;
      return a.localeCompare(b);
    });
}

/** Arquivos da pasta que fogem da convenção `NNN_descricao.sql`. */
function findConventionViolations(dir = MIGRATIONS_DIR) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((file) => {
    if (!fs.statSync(path.join(dir, file)).isFile()) return false;
    if (!/\.sql$/i.test(file)) return true;
    return !/^\d+_[A-Za-z0-9_]+\.sql$/.test(file);
  });
}

async function ensureControlTable(db) {
  await db.exec(CONTROL_TABLE_DDL);
}

async function loadApplied(db) {
  const { rows } = await db.query(
    "SELECT migration_name, checksum FROM schema_migrations",
  );
  const applied = new Map();
  rows.forEach((row) => {
    applied.set(String(row.migration_name), row.checksum || null);
  });
  return applied;
}

/**
 * Aplica as migrations pendentes.
 * @param {{query:Function, exec:Function, transaction:Function}} db
 * @param {{dryRun?:boolean, log?:Function}} options
 */
async function runMigrations(db, options = {}) {
  const log = options.log || ((msg) => console.log(msg));
  const dryRun = Boolean(options.dryRun);

  await ensureControlTable(db);
  const applied = await loadApplied(db);
  const files = listMigrationFiles();

  const violations = findConventionViolations();
  if (violations.length) {
    log(
      `[migrations] ATENCAO: fora da convencao NNN_*.sql (ignorados): ${violations.join(", ")}`,
    );
  }

  const pending = [];
  const skipped = [];
  const warnings = [];

  for (const file of files) {
    const script = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
    const checksum = checksumOf(script);

    if (!applied.has(file)) {
      pending.push({ file, script, checksum });
      continue;
    }
    const appliedChecksum = applied.get(file);
    if (appliedChecksum && appliedChecksum !== checksum) {
      warnings.push(
        `${file}: checksum alterado depois de aplicado ` +
          `(${appliedChecksum.slice(0, 12)} -> ${checksum.slice(0, 12)}); revise manualmente.`,
      );
    }
    skipped.push(file);
  }

  const appliedBy =
    `${os.hostname()}:${process.pid}:${process.env.USERNAME || ""}`.trim();

  if (dryRun) {
    return {
      dryRun: true,
      pending: pending.map((item) => item.file),
      skipped,
      warnings,
      applied: [],
    };
  }

  const results = [];
  for (const item of pending) {
    const startedAt = Date.now();
    log(`[migrations] aplicando ${item.file}...`);
    try {
      await db.transaction(async ({ query }) => {
        for (const batch of splitBatches(item.script)) {
          await query(batch);
        }
        await query(
          `INSERT INTO schema_migrations (migration_name, checksum, duration_ms, applied_by)
           VALUES ($1, $2, $3, $4)`,
          [
            item.file,
            item.checksum,
            Date.now() - startedAt,
            appliedBy.slice(0, 200),
          ],
        );
      });
      log(`[migrations] OK ${item.file} (${Date.now() - startedAt}ms)`);
      results.push({
        file: item.file,
        ok: true,
        durationMs: Date.now() - startedAt,
      });
    } catch (err) {
      log(`[migrations] FALHA ${item.file}: ${err.message}`);
      throw new Error(
        `Migration ${item.file} falhou e foi revertida: ${err.message}`,
      );
    }
  }

  warnings.forEach((warning) => log(`[migrations] AVISO ${warning}`));
  log(
    `[migrations] concluido: ${results.length} aplicada(s), ${skipped.length} já existente(s).`,
  );

  return {
    dryRun: false,
    pending: pending.map((item) => item.file),
    skipped,
    warnings,
    applied: results,
  };
}

module.exports = runMigrations;
module.exports.listMigrationFiles = listMigrationFiles;
module.exports.findConventionViolations = findConventionViolations;
module.exports.splitBatches = splitBatches;
module.exports.checksumOf = checksumOf;
module.exports.MIGRATIONS_DIR = MIGRATIONS_DIR;

