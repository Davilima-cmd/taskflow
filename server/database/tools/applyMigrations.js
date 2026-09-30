/**
 * Aplica as migrations pendentes e VERIFICA o resultado — escreve um relatório
 * completo em `migration-report.txt` (mesma pasta). Isso permite validar a
 * aplicação mesmo quando o processo leva tempo para concluir (banco remoto).
 *
 *   node server/database/tools/applyMigrations.js
 *
 * Passos:
 *   1. dry-run (lista pendentes + avisos);
 *   2. aplica;
 *   3. verifica schema_migrations, tabelas e colunas-chave.
 */
const path = require("node:path");
const fs = require("node:fs");
const db = require("../../db");
const runMigrations = require("../migrationRunner");

const OUT = path.join(__dirname, "migration-report.txt");
const lines = [];
const log = (msg) => lines.push(String(msg));

async function main() {
  try {
    log("=== DRY RUN ===");
    const dry = await runMigrations(db, { dryRun: true, log });
    log(JSON.stringify(dry, null, 2));

    log("");
    log("=== APPLY ===");
    const result = await runMigrations(db, { log });
    log(JSON.stringify(result, null, 2));

    log("");
    log("=== VERIFY ===");
    const applied = await db.query(
      "SELECT migration_name, applied_at FROM schema_migrations ORDER BY id",
    );
    log(
      "schema_migrations: " +
        (applied.rows
          .map((r) => `${r.migration_name} @ ${r.applied_at}`)
          .join(" | ") || "(vazia)"),
    );

    const tables = await db.query(
      `SELECT name FROM sys.tables WHERE name IN
        ('faturamentos','saldos_estoque','grupos','grupo_fornecedor',
         'audit_logs','notification_ack','schema_migrations') ORDER BY name`,
    );
    log("tabelas presentes: " + tables.rows.map((r) => r.name).join(", "));

    const salCols = await db.query(
      "SELECT name FROM sys.columns WHERE object_id = OBJECT_ID(N'saldos_estoque') ORDER BY column_id",
    );
    log("saldos_estoque: " + salCols.rows.map((r) => r.name).join(", "));

    const fatCols = await db.query(
      "SELECT name FROM sys.columns WHERE object_id = OBJECT_ID(N'faturamentos') ORDER BY column_id",
    );
    log("faturamentos: " + fatCols.rows.map((r) => r.name).join(", "));

    log("");
    log("CONCLUIDO");
  } catch (err) {
    log("");
    log("ERRO: " + ((err && err.stack) || err));
  } finally {
    fs.writeFileSync(OUT, lines.join("\n"), "utf8");
    await db.closeDb();
  }
}

main();
