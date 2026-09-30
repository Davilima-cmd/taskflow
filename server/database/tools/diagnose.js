/**
 * Compara colunas REAIS (SQL Server) com as colunas usadas pelo código.
 *
 *   node server/database/tools/diagnose.js
 *
 * Somente leitura. Não altera nada no banco.
 */
const db = require("../../db");

const TABLES = [
  "saldos_estoque",
  "movimentos_estoque",
  "products",
  "tasks",
  "financial_records",
  "compras",
  "order_items",
  "customers",
  "sellers",
  "armazens",
  "payment_receipts",
  "users",
  "companies",
];

async function main() {
  try {
    const tables = await db.query(
      `SELECT name FROM sys.tables WHERE name IN (
        'product_stock_movements','audit_logs','notification_ack','grupos',
        'grupo_fornecedor','schema_migrations','faturamentos'
      ) ORDER BY name`,
    );
    console.log(
      "TABELAS ALVO PRESENTES:",
      tables.rows.map((r) => r.name).join(", ") || "(nenhuma)",
    );

    for (const table of TABLES) {
      const cols = await db.query(
        `SELECT c.name AS col
           FROM sys.columns c
          WHERE c.object_id = OBJECT_ID($1)
          ORDER BY c.column_id`,
        [table],
      );
      console.log(
        `${table}: ${cols.rows.map((r) => r.col).join(", ") || "(TABELA AUSENTE)"}`,
      );
    }

    const dupes = await db.query(
      `SELECT COUNT(*) AS total FROM (
         SELECT company_id, product_id
           FROM saldos_estoque WHERE deleted_at IS NULL
          GROUP BY company_id, product_id
         HAVING COUNT(*) > 1) x`,
    );
    console.log("SALDOS DUPLICADOS (empresa,produto):", dupes.rows[0].total);

    const fkNames = await db.query(
      `SELECT name FROM sys.foreign_keys WHERE name LIKE 'FK[_]%' ORDER BY name`,
    );
    console.log(
      "FKs existentes:",
      fkNames.rows.map((r) => r.name).join(", ") || "(nenhuma)",
    );
  } catch (err) {
    console.error("diagnose falhou:", err.message);
    process.exitCode = 1;
  } finally {
    await db.closeDb();
  }
}

main();
