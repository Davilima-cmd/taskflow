/**
 * Migration 001: Estrutura Inicial do Banco de Dados
 * Responsável pela definição inicial de tabelas base.
 */

async function up(db) {
  // Exemplo de execução no futuro:
  // await db.query(`CREATE TABLE ...`);
  console.log('⏩ Executando Migration 001: Initial Structure');
}

async function down(db) {
  // Desfaz as alterações realizadas na função up
  console.log('⏪ Revertendo Migration 001: Initial Structure');
}

module.exports = {
  id: '001_initial_structure',
  up,
  down,
};
