const db = require("../../db");

const EstoqueRepository = {
  async listProdutos(companyId, filters = {}) {
    const params = [];
    let sqlText = `SELECT p.*, COALESCE(s.quantity, 0) AS quantity, COALESCE(s.reserved_quantity, 0) AS reserved_quantity, COALESCE(s.available_quantity, 0) AS available_quantity
      FROM products p
      LEFT JOIN saldos_estoque s ON s.product_id = p.id AND s.deleted_at IS NULL
      WHERE p.deleted_at IS NULL`;

    if (companyId) {
      params.push(companyId);
      sqlText += " AND p.company_id = $1";
    }

    if (filters.search) {
      const term = `%${String(filters.search).trim()}%`;
      params.push(term, term, term);
      sqlText += ` AND (p.name LIKE $${params.length - 2} OR p.description LIKE $${params.length - 1} OR p.category LIKE $${params.length})`;
    }

    sqlText += " ORDER BY p.name ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async findProdutoById(id, companyId) {
    const params = [id];
    let sqlText = `SELECT p.*, COALESCE(s.quantity, 0) AS quantity, COALESCE(s.reserved_quantity, 0) AS reserved_quantity, COALESCE(s.available_quantity, 0) AS available_quantity
      FROM products p
      LEFT JOIN saldos_estoque s ON s.product_id = p.id AND s.deleted_at IS NULL
      WHERE p.id = $1 AND p.deleted_at IS NULL`;
    if (companyId) {
      params.push(companyId);
      sqlText += " AND p.company_id = $2";
    }
    const { rows } = await db.query(sqlText, params);
    return rows[0] || null;
  },

  async createProduto(data) {
    const { rows } = await db.query(
      `INSERT INTO products (name, description, price, category, image_url, company_id, sku, unidade, preco_custo, preco_venda, estoque_minimo, status, observacoes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *`,
      [
        String(data.name || data.nome || "").trim(),
        data.description || data.observacoes || "",
        Number(data.price || data.preco_venda || 0),
        data.category || data.status || "Geral",
        data.image_url || null,
        data.company_id ?? null,
        data.sku || data.codigo || null,
        data.unidade || "UN",
        Number(data.preco_custo || 0),
        Number(data.preco_venda || 0),
        Number(data.estoque_minimo || 0),
        data.status || "ativo",
        data.observacoes ?? null,
      ],
    );
    return rows[0];
  },

  async updateProduto(id, companyId, data) {
    const fields = [
      "name",
      "description",
      "price",
      "category",
      "sku",
      "unidade",
      "preco_custo",
      "preco_venda",
      "estoque_minimo",
      "status",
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

    if (!sets.length) return this.findProdutoById(id, companyId);
    params.push(id);
    let sqlText = `UPDATE products SET ${sets.join(", ")}, updated_at = GETDATE() WHERE id = $${params.length}`;
    if (companyId) {
      params.push(companyId);
      sqlText += ` AND company_id = $${params.length}`;
    }
    await db.query(sqlText, params);
    return this.findProdutoById(id, companyId);
  },

  async softDeleteProduto(id, companyId) {
    const params = [id];
    let sqlText =
      "UPDATE products SET deleted_at = GETDATE() WHERE id = $1 AND deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $2";
    }
    const { rowCount } = await db.query(sqlText, params);
    return rowCount > 0;
  },

  async listArmazens(companyId) {
    const params = [];
    let sqlText = "SELECT * FROM armazens WHERE deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $1";
    }
    sqlText += " ORDER BY nome ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async createArmazem(data) {
    const { rows } = await db.query(
      "INSERT INTO armazens (company_id, nome, endereco, observacoes, status, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,GETDATE(),GETDATE()) RETURNING *",
      [
        data.company_id ?? null,
        data.nome,
        data.endereco ?? null,
        data.observacoes ?? null,
        data.status || "ativo",
      ],
    );
    return rows[0];
  },

  async listSaldos(companyId, filters = {}) {
    const params = [];
    let sqlText = "SELECT * FROM saldos_estoque WHERE deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $1";
    }
    if (filters.produto_id) {
      params.push(Number(filters.produto_id));
      sqlText += ` AND product_id = $${params.length}`;
    }
    sqlText += " ORDER BY product_id ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async createMovimentoEstoque(data) {
    const { rows } = await db.query(
      `INSERT INTO movimentos_estoque (company_id, product_id, armazem_id, tipo, quantidade, custo_unitario, origem_tipo, origem_id, documento_id, data, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,GETDATE()) RETURNING *`,
      [
        data.company_id ?? null,
        Number(data.produto_id),
        Number(data.armazem_id),
        data.tipo || "entrada",
        Number(data.quantidade || 0),
        Number(data.custo_unitario || 0),
        data.origem_tipo || "manual",
        data.origem_id ?? null,
        data.documento_id ?? null,
        data.data || new Date().toISOString(),
      ],
    );
    return rows[0];
  },
};

module.exports = EstoqueRepository;
