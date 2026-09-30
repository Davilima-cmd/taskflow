/**
 * Diferença entre dois snapshots de schema (schema-snapshot-*.json).
 *
 *   node server/database/tools/diffSnapshot.js <antes> <depois>
 *
 * Reporta: tabelas novas/removidas e colunas novas/removidas por tabela.
 * Somente leitura.
 */
const fs = require("node:fs");
const path = require("node:path");

function load(p) {
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

function tableCols(snapshot, name) {
  const t = (snapshot.tables || {})[name];
  if (!t) return null;
  return new Set((t.columns || []).map((c) => c.column_name || c.name));
}

const [beforePath, afterPath] = process.argv.slice(2);
if (!beforePath || !afterPath) {
  console.error("Uso: node diffSnapshot.js <antes.json> <depois.json>");
  process.exit(1);
}
const before = load(beforePath);
const after = load(afterPath);

const beforeTables = new Set(Object.keys(before.tables || {}));
const afterTables = new Set(Object.keys(after.tables || {}));

const newTables = [...afterTables].filter((t) => !beforeTables.has(t)).sort();
const removedTables = [...beforeTables].filter((t) => !afterTables.has(t)).sort();
const commonTables = [...beforeTables].filter((t) => afterTables.has(t)).sort();

const newCols = {};
const removedCols = {};
for (const t of commonTables) {
  const bc = tableCols(before, t) || new Set();
  const ac = tableCols(after, t) || new Set();
  const added = [...ac].filter((c) => !bc.has(c)).sort();
  const dropped = [...bc].filter((c) => !ac.has(c)).sort();
  if (added.length) newCols[t] = added;
  if (dropped.length) removedCols[t] = dropped;
}

console.log(`TABELAS: antes=${beforeTables.size} depois=${afterTables.size}`);
console.log(`NOVAS:   ${newTables.join(", ") || "(nenhuma)"}`);
console.log(`REMOVIDAS: ${removedTables.join(", ") || "(nenhuma)"}`);
console.log("");
if (Object.keys(newCols).length) {
  console.log("COLUNAS ADICIONADAS:");
  for (const [t, cols] of Object.entries(newCols)) console.log(`  ${t}: ${cols.join(", ")}`);
} else {
  console.log("COLUNAS ADICIONADAS: (nenhuma)");
}
console.log("");
if (Object.keys(removedCols).length) {
  console.log("COLUNAS REMOVIDAS:");
  for (const [t, cols] of Object.entries(removedCols)) console.log(`  ${t}: ${cols.join(", ")}`);
} else {
  console.log("COLUNAS REMOVIDAS: (nenhuma)");
}
