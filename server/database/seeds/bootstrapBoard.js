const BOARD_SEED = `
-- Seed de bootstrap: quadro inicial (idempotente)
IF NOT EXISTS (SELECT 1 FROM boards)
BEGIN
  DECLARE @board_id INT;
  INSERT INTO boards (name) VALUES (N'RED''ELICIAS');
  SET @board_id = SCOPE_IDENTITY();

  INSERT INTO [columns] (board_id, name, position) VALUES (@board_id, N'PENDENTE', 0);
  INSERT INTO [columns] (board_id, name, position) VALUES (@board_id, N'EM PRODUCAO', 1);
  INSERT INTO [columns] (board_id, name, position) VALUES (@board_id, N'FINALIZADO', 2);
  INSERT INTO [columns] (board_id, name, position) VALUES (@board_id, N'EMBALANDO', 3);
  INSERT INTO [columns] (board_id, name, position) VALUES (@board_id, N'SEPARADO', 4);
  INSERT INTO [columns] (board_id, name, position) VALUES (@board_id, N'ENTREGA', 5);
  INSERT INTO [columns] (board_id, name, position) VALUES (@board_id, N'CONCLUIDO', 6);

  PRINT 'Quadro inicial RED''ELICIAS criado.';
END`;

/**
 * Seeds de bootstrap — dados mínimos para o sistema subir utilizável.
 * Idempotentes por definição: podem rodar a cada boot.
 *
 * @param {{query: Function}} db
 */
async function run({ query }) {
  await query(BOARD_SEED);
}

module.exports = { run, BOARD_SEED };
