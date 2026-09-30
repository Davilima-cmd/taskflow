/**
 * Smoke test SOMENTE LEITURA: executa as queries exatas dos repositórios que
 * estavam quebrados por lacunas de schema, para provar que agora resolvem as
 * colunas sem erro. Não grava nada.
 *
 *   node server/database/tools/smokeReads.js
 */
const db = require("../../db");

const COMPANY = 1; // valor arbitrário: o objetivo é validar coluna/plan, não dados

const checks = [
  {
    name: "estoque._loadSaldo (usa saldos_estoque.armazem_id)",
    sql: `SELECT TOP (1) * FROM saldos_estoque
          WHERE company_id = $1 AND product_id = $2 AND armazem_id = $3 AND deleted_at IS NULL
          ORDER BY id DESC`,
    params: [COMPANY, 1, 1],
  },
  {
    name: "estoque.listProdutos (JOIN saldos_estoque)",
    sql: `SELECT p.*,
            COALESCE(s.quantity, 0) AS quantity,
            COALESCE(s.reserved_quantity, 0) AS reserved_quantity,
            (COALESCE(s.quantity, 0) - COALESCE(s.reserved_quantity, 0)) AS available_quantity,
            COALESCE(p.estoque_minimo, 0) AS min_stock
          FROM products p
          LEFT JOIN saldos_estoque s ON s.product_id = p.id AND s.deleted_at IS NULL
          WHERE p.deleted_at IS NULL AND p.company_id = $1
          ORDER BY p.name ASC`,
    params: [COMPANY],
  },
  {
    name: "estoque.movimentos (movimentos_estoque + colunas rod1)",
    sql: `SELECT TOP (5) m.*, p.name AS product_name, a.nome AS armazem_nome
          FROM movimentos_estoque m
          LEFT JOIN products p ON p.id = m.product_id
          LEFT JOIN armazens a ON a.id = m.armazem_id
          WHERE m.company_id = $1
          ORDER BY m.id DESC`,
    params: [COMPANY],
  },
  {
    name: "faturamento.list (tabela faturamentos)",
    sql: `SELECT * FROM faturamentos WHERE deleted_at IS NULL AND company_id = $1
          ORDER BY vencimento DESC, created_at DESC`,
    params: [COMPANY],
  },
  {
    name: "faturamento.summary (agregados)",
    sql: `SELECT
            COALESCE(SUM(CASE WHEN status = 'PENDENTE' THEN valor_total ELSE 0 END), 0) AS pendente,
            COALESCE(SUM(CASE WHEN status = 'PAGO' THEN valor_total ELSE 0 END), 0) AS pago,
            COALESCE(SUM(CASE WHEN status = 'ATRASADO' THEN valor_total ELSE 0 END), 0) AS atrasado,
            COALESCE(SUM(valor_total), 0) AS total
          FROM faturamentos WHERE deleted_at IS NULL AND company_id = $1`,
    params: [COMPANY],
  },
];

async function main() {
  let failures = 0;
  for (const check of checks) {
    try {
      const { rows } = await db.query(check.sql, check.params);
      console.log(`OK   [${rows.length} linhas] ${check.name}`);
    } catch (err) {
      failures += 1;
      console.error(`FALHA ${check.name}: ${err.message}`);
    }
  }
  console.log("");
  console.log(failures === 0 ? "TODAS AS QUERIAS EXECUTARAM SEM ERRO." : `${failures} query(s) falharam.`);
  await db.closeDb();
  process.exitCode = failures === 0 ? 0 : 1;
}

main();
