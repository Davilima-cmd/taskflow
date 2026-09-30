/**
 * CLI do runner de migrations — SQL Server (T-SQL).
 *
 *   node server/database/runMigrations.js            (aplica pendentes)
 *   node server/database/runMigrations.js --dry-run  (apenas lista)
 *
 * Também é invocado automaticamente pelo boot (`initDb` em server/db.js).
 */
const runMigrations = require("./migrationRunner");

if (require.main === module) {
  const dryRun = process.argv.includes("--dry-run");
  const db = require("../db");
  runMigrations(db, { dryRun })
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
      process.exitCode = 0;
    })
    .catch((err) => {
      console.error(err.message);
      process.exitCode = 1;
    })
    .finally(() => db.closeDb());
} else {
  module.exports = runMigrations;
}
