const db = require("../../db");
const { requireCompanyId } = require("../../utils/tenant");

const DocumentosSaidaRepository = {
  async list(companyId, filters = {}) {
    const scope = requireCompanyId(companyId, "listar documentos de saída");
    const params = [scope];
    let sqlText = `SELECT * FROM documentos_saida
      WHERE deleted_at IS NULL AND company_id = $1`;
    if (filters.pedido_id) {
      params.push(Number(filters.pedido_id));
      sqlText += ` AND pedido_id = $${params.length}`;
    }
    if (filters.status) {
      params.push(String(filters.status).trim().toUpperCase());
      sqlText += ` AND status = $${params.length}`;
    }
    sqlText += " ORDER BY created_at DESC, id DESC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async findById(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar documento de saída");
    const { rows } = await db.query(
      "SELECT * FROM documentos_saida WHERE id = $1 AND deleted_at IS NULL AND company_id = $2",
      [id, scope],
    );
    return rows[0] || null;
  },

  async itensForDocumento(documentoId, companyId) {
    const scope = requireCompanyId(companyId, "consultar itens da saída");
    const { rows } = await db.query(
      `SELECT * FROM documentos_saida_itens
        WHERE documento_saida_id = $1 AND company_id = $2
        ORDER BY id ASC`,
      [documentoId, scope],
    );
    return rows;
  },

  /**
   * Quantidade já saída por produto, para um pedido (todas as saídas
   * emitidas dele). Usada para validar saída parcial: a soma do que já
   * saiu + o que se quer dar saída não pode passar a quantidade pedida.
   */
  async quantidadeJaSaiuPorProduto(pedidoId, companyId) {
    const scope = requireCompanyId(companyId, "consultar saídas do pedido");
    const { rows } = await db.query(
      `SELECT i.product_id, COALESCE(SUM(i.quantidade), 0) AS quantidade
         FROM documentos_saida_itens i
        INNER JOIN documentos_saida d ON d.id = i.documento_saida_id
        WHERE d.pedido_id = $1 AND d.company_id = $2 AND d.deleted_at IS NULL
        GROUP BY i.product_id`,
      [pedidoId, scope],
    );
    return rows;
  },

  async create(data) {
    const companyId = requireCompanyId(data.company_id, "criar documento de saída");
    const { rows } = await db.query(
      `INSERT INTO documentos_saida (
         company_id, pedido_id, ordem_producao_id, cliente, vendedor,
         valor_total, status, sem_ordem_producao, data_emissao,
         observacoes, created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,GETDATE(),$9,GETDATE(),GETDATE())
       RETURNING *`,
      [
        companyId,
        data.pedido_id,
        data.ordem_producao_id ?? null,
        data.cliente ?? null,
        data.vendedor ?? null,
        Number(data.valor_total || 0),
        String(data.status || "EMITIDO").trim().toUpperCase(),
        data.sem_ordem_producao ? 1 : 0,
        data.observacoes ?? null,
      ],
    );
    return rows[0];
  },

  async insertItens(documentoId, itens, companyId) {
    const scope = requireCompanyId(companyId, "inserir itens da saída");
    const safeItens = Array.isArray(itens) ? itens : [];
    const criados = [];
    for (const item of safeItens) {
      const quantidade = Number(item.quantidade || 0);
      const preco = Number(item.preco_unitario || 0);
      const { rows } = await db.query(
        `INSERT INTO documentos_saida_itens (
           documento_saida_id, company_id, product_id, product_name,
           armazem_id, quantidade, preco_unitario, subtotal
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         RETURNING *`,
        [
          documentoId,
          scope,
          item.product_id || null,
          String(item.product_name || "").trim(),
          item.armazem_id || null,
          quantidade,
          preco,
          Math.round(quantidade * preco * 100) / 100,
        ],
      );
      if (rows[0]) criados.push(rows[0]);
    }
    return criados;
  },
};

module.exports = DocumentosSaidaRepository;
