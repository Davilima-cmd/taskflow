const db = require("../../db");
const { requireCompanyId } = require("../../utils/tenant");
const EstoqueRepository = require("../estoque/repository");

/**
 * Consultas reais usadas pelas respostas da IA gerencial.
 * Nenhum dado é inventado: cada resposta vem destas queries (todas isoladas
 * por company_id) ou é declarada como indisponível.
 */
const IaRepository = {
  async contasPorTipo(companyId, type, dias) {
    const scope = requireCompanyId(companyId, "consultar títulos em aberto");
    const janela = Number(dias) || 30;
    const resumo = await db.query(
      `SELECT
          COALESCE(SUM(amount), 0) AS total,
          COUNT(1) AS titulos,
          COALESCE(SUM(CASE WHEN due_date < CAST(GETDATE() AS DATE) THEN amount ELSE 0 END), 0) AS vencido
       FROM financial_records
       WHERE deleted_at IS NULL
         AND company_id = $1
         AND type = $2
         AND paid_at IS NULL
         AND COALESCE(status, '') IN ('PENDENTE', 'ATRASADO')
         AND due_date IS NOT NULL
         AND due_date <= DATEADD(day, $3, GETDATE())`,
      [scope, type, janela],
    );
    const itens = await db.query(
      `SELECT TOP (50) id, description, amount, status, due_date, category
       FROM financial_records
       WHERE deleted_at IS NULL
         AND company_id = $1
         AND type = $2
         AND paid_at IS NULL
         AND COALESCE(status, '') IN ('PENDENTE', 'ATRASADO')
         AND due_date IS NOT NULL
         AND due_date <= DATEADD(day, $3, GETDATE())
       ORDER BY due_date ASC`,
      [scope, type, janela],
    );
    return { ...(resumo.rows[0] || {}), itens: itens.rows, janela_dias: janela };
  },

  async vendasPeriodo(companyId, dias) {
    const scope = requireCompanyId(companyId, "consultar vendas do período");
    const janela = Number(dias) || 30;
    const { rows } = await db.query(
      `SELECT COUNT(1) AS pedidos,
              COALESCE(SUM(valor_total), 0) AS faturamento,
              COALESCE(AVG(valor_total), 0) AS ticket_medio
       FROM tasks
       WHERE deleted_at IS NULL
         AND company_id = $1
         AND created_at >= DATEADD(day, -$2, GETDATE())`,
      [scope, janela],
    );
    return { ...(rows[0] || {}), janela_dias: janela };
  },

  async financeiroPeriodo(companyId, dias) {
    const scope = requireCompanyId(companyId, "consultar resultado do período");
    const janela = Number(dias) || 30;
    const { rows } = await db.query(
      `SELECT
          COALESCE(SUM(CASE WHEN type = 'RECEITA' THEN amount ELSE 0 END), 0) AS receitas,
          COALESCE(SUM(CASE WHEN type = 'DESPESA' THEN amount ELSE 0 END), 0) AS despesas,
          COALESCE(SUM(CASE WHEN type = 'RECEITA' AND COALESCE(status,'') = 'PAGO' THEN amount ELSE 0 END), 0) AS receitas_pagas,
          COALESCE(SUM(CASE WHEN type = 'DESPESA' AND COALESCE(status,'') = 'PAGO' THEN amount ELSE 0 END), 0) AS despesas_pagas
       FROM financial_records
       WHERE deleted_at IS NULL
         AND company_id = $1
         AND COALESCE(due_date, created_at) >= DATEADD(day, -$2, GETDATE())`,
      [scope, janela],
    );
    return { ...(rows[0] || {}), janela_dias: janela };
  },

  async titulosVencidos(companyId) {
    const scope = requireCompanyId(companyId, "consultar títulos vencidos");
    const { rows } = await db.query(
      `SELECT TOP (50) id, type, description, amount, due_date, status
       FROM financial_records
       WHERE deleted_at IS NULL
         AND company_id = $1
         AND paid_at IS NULL
         AND COALESCE(status, '') IN ('PENDENTE', 'ATRASADO')
         AND due_date IS NOT NULL
         AND due_date < CAST(GETDATE() AS DATE)
       ORDER BY due_date ASC`,
      [scope],
    );
    return rows;
  },

  /**
   * Margem por produto de uma janela de tempo.
   * `offsetDias` permite ler a janela anterior para comparação.
   */
  async margemPorProduto(companyId, dias, offsetDias = 0) {
    const scope = requireCompanyId(companyId, "analisar margem por produto");
    const janela = Number(dias) || 30;
    const offset = Math.max(0, Number(offsetDias) || 0);
    const { rows } = await db.query(
      `SELECT p.id, p.name,
              COALESCE(p.preco_custo, 0) AS preco_custo,
              COALESCE(p.preco_venda, 0) AS preco_venda,
              COALESCE(SUM(oi.quantity), 0) AS quantidade,
              COALESCE(SUM(oi.price * oi.quantity), 0) AS receita
       FROM products p
       JOIN order_items oi ON oi.product_id = p.id
       JOIN tasks t ON t.id = oi.task_id
       WHERE p.deleted_at IS NULL
         AND p.company_id = $1
         AND t.deleted_at IS NULL
         AND t.company_id = $1
         AND t.created_at >= DATEADD(day, -(CAST($2 AS INT) + CAST($3 AS INT)), GETDATE())
         AND t.created_at < DATEADD(day, -CAST($3 AS INT), GETDATE())
       GROUP BY p.id, p.name, p.preco_custo, p.preco_venda
       ORDER BY receita DESC`,
      [scope, janela, offset],
    );
    return { itens: rows, janela_dias: janela, offset_dias: offset };
  },

  estoqueAbaixoMinimo(companyId) {
    return EstoqueRepository.listAbaixoMinimo(companyId);
  },

  consumoParaCompra(companyId, dias) {
    return EstoqueRepository.listConsumoParaCompra(companyId, dias);
  },
};

module.exports = IaRepository;
