const db = require("../../db");
const { requireCompanyId } = require("../../utils/tenant");

const OrcamentosRepository = {
  async list(companyId, filters = {}) {
    const scope = requireCompanyId(companyId, "listar orçamentos");
    const params = [scope];
    let sqlText = "SELECT * FROM orcamentos WHERE deleted_at IS NULL AND company_id = $1";
    if (filters.status) {
      params.push(String(filters.status).trim().toUpperCase());
      sqlText += ` AND status = $${params.length}`;
    }
    if (filters.cliente) {
      params.push(`%${String(filters.cliente).trim()}%`);
      sqlText += ` AND cliente LIKE $${params.length}`;
    }
    sqlText += " ORDER BY created_at DESC, id DESC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async findById(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar orçamento");
    const { rows } = await db.query(
      "SELECT * FROM orcamentos WHERE id = $1 AND deleted_at IS NULL AND company_id = $2",
      [id, scope],
    );
    return rows[0] || null;
  },

  async itensForOrcamento(orcamentoId, companyId) {
    const scope = requireCompanyId(companyId, "consultar itens do orçamento");
    const { rows } = await db.query(
      `SELECT * FROM orcamentos_itens
        WHERE orcamento_id = $1 AND company_id = $2
        ORDER BY id ASC`,
      [orcamentoId, scope],
    );
    return rows;
  },

  async create(data) {
    const companyId = requireCompanyId(data.company_id, "criar orçamento");
    const { rows } = await db.query(
      `INSERT INTO orcamentos (
         company_id, vendedor, cliente, customer_id, seller_id,
         valor_total, status, validade, pedido_id, observacoes,
         created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,GETDATE(),GETDATE())
       RETURNING *`,
      [
        companyId,
        data.vendedor ?? null,
        data.cliente ?? null,
        data.customer_id ?? null,
        data.seller_id ?? null,
        Number(data.valor_total || 0),
        String(data.status || "ABERTO").trim().toUpperCase(),
        data.validade || null,
        data.pedido_id ?? null,
        data.observacoes ?? null,
      ],
    );
    return rows[0];
  },

  async insertItens(orcamentoId, itens, companyId) {
    const scope = requireCompanyId(companyId, "inserir itens do orçamento");
    const safeItens = Array.isArray(itens) ? itens : [];
    const criados = [];
    for (const item of safeItens) {
      const quantidade = Number(item.quantidade || 0);
      const preco = Number(item.preco_unitario || 0);
      const { rows } = await db.query(
        `INSERT INTO orcamentos_itens (
           orcamento_id, company_id, product_id, product_name,
           quantidade, preco_unitario, subtotal
         ) VALUES ($1,$2,$3,$4,$5,$6,$7)
         RETURNING *`,
        [
          orcamentoId,
          scope,
          item.product_id || null,
          String(item.product_name || "").trim(),
          quantidade,
          preco,
          Math.round(quantidade * preco * 100) / 100,
        ],
      );
      if (rows[0]) criados.push(rows[0]);
    }
    return criados;
  },

  async replaceItens(orcamentoId, itens, companyId) {
    const scope = requireCompanyId(companyId, "substituir itens do orçamento");
    await db.query("DELETE FROM orcamentos_itens WHERE orcamento_id = $1", [
      orcamentoId,
    ]);
    return this.insertItens(orcamentoId, itens, scope);
  },

  async update(id, companyId, data) {
    const scope = requireCompanyId(companyId, "atualizar orçamento");
    const fields = [
      "vendedor",
      "cliente",
      "customer_id",
      "seller_id",
      "valor_total",
      "status",
      "validade",
      "pedido_id",
      "observacoes",
    ];
    const sets = [];
    const params = [];
    fields.forEach((field) => {
      if (data[field] !== undefined) {
        params.push(data[field]);
        sets.push(`${field} = $${params.length}`);
      }
    });
    if (!sets.length) return this.findById(id, scope);
    params.push(id, scope);
    const sqlText = `UPDATE orcamentos SET ${sets.join(", ")}, updated_at = GETDATE() WHERE id = $${params.length - 1} AND company_id = $${params.length}`;
    await db.query(sqlText, params);
    return this.findById(id, scope);
  },

  async softDelete(id, companyId) {
    const scope = requireCompanyId(companyId, "remover orçamento");
    const { rowCount } = await db.query(
      "UPDATE orcamentos SET deleted_at = GETDATE() WHERE id = $1 AND deleted_at IS NULL AND company_id = $2",
      [id, scope],
    );
    return rowCount > 0;
  },
};

module.exports = OrcamentosRepository;
