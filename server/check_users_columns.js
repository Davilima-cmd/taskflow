const { query } = require('./db');

async function check() {
  try {
    const result = await query("SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'users'");
    console.log('Colunas users:', result.rows.map(r => r.COLUMN_NAME));
  } catch(err) {
    console.log('Error:', err.message);
  }
  process.exit(0);
}
check();
