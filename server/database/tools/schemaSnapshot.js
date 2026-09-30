/**
 * Snapshot somente-leitura do schema real (SQL Server).
 *
 * Uso:
 *   node server/database/tools/schemaSnapshot.js [arquivo-saida.json]
 *
 * Para: inspecionar o schema aplicado, comparar com migrations e servir de
 * insumo para testes de integração. NÃO executa nenhuma escrita.
 */
const fs = require("node:fs");
const path = require("node:path");
const db = require("../../db");

async function snapshot() {
  const tables = await db.query(
    `SELECT t.name AS table_name
       FROM sys.tables t
       ORDER BY t.name`,
  );

  const result = { tables: {} };

  for (const row of tables.rows) {
    const tableName = row.table_name;

    const columns = await db.query(
      `SELECT c.name AS column_name,
              ty.name AS data_type,
              c.max_length,
              c.is_nullable,
              c.is_identity
         FROM sys.columns c
         JOIN sys.types ty ON ty.user_type_id = c.user_type_id
        WHERE c.object_id = OBJECT_ID($1)
        ORDER BY c.column_id`,
      [tableName],
    );

    const indexes = await db.query(
      `SELECT i.name AS index_name, i.is_unique, i.is_primary_key,
              COL_NAME(ic.object_id, ic.column_id) AS column_name,
              ic.key_ordinal
         FROM sys.indexes i
         JOIN sys.index_columns ic
           ON ic.object_id = i.object_id AND ic.index_id = i.index_id
        WHERE i.object_id = OBJECT_ID($1) AND i.type > 0
        ORDER BY i.name, ic.key_ordinal`,
      [tableName],
    );

    const fks = await db.query(
      `SELECT fk.name AS fk_name,
              COL_NAME(fkc.parent_object_id, fkc.parent_column_id) AS column_name,
              OBJECT_NAME(fkc.referenced_object_id) AS ref_table,
              COL_NAME(fkc.referenced_object_id, fkc.referenced_column_id) AS ref_column,
              fk.delete_referential_action_desc AS on_delete
         FROM sys.foreign_keys fk
         JOIN sys.foreign_key_columns fkc
           ON fkc.constraint_object_id = fk.object_id
        WHERE fk.parent_object_id = OBJECT_ID($1)
        ORDER BY fk.name`,
      [tableName],
    );

    result.tables[tableName] = {
      columns: columns.rows,
      indexes: indexes.rows,
      foreign_keys: fks.rows,
    };
  }

  return result;
}

async function main() {
  const outPath =
    process.argv[2] ||
    path.join(__dirname, "..", "schema-snapshot.json");

  try {
    const data = await snapshot();
    fs.writeFileSync(outPath, JSON.stringify(data, null, 2), "utf8");
    console.log(
      `Snapshot gravado: ${outPath} (${Object.keys(data.tables).length} tabelas)`,
    );
    process.exitCode = 0;
  } catch (err) {
    console.error("Falha ao gerar snapshot:", err.message);
    process.exitCode = 1;
  } finally {
    await db.closeDb();
  }
}

if (require.main === module) {
  main();
}

module.exports = { snapshot };
