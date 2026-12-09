const db = require("../../db");
const { requireCompanyId } = require("../../utils/tenant");

// ?????????????????????????????????????????????????????????????????????????
// ?? MODULO CATALOGO ? Produtos e categorias (sempre por empresa)
// Isolamento: fail-closed. Sem company_id a consulta e recusada.
// ?????????????????????????????????????????????????????????????????????????
const CatalogoRepository = {
  async listProducts(companyId, search = null) {
    const scope = requireCompanyId(companyId, "listar produtos do catalogo");
    const params = [scope];
    let sqlText =
      "SELECT * FROM products WHERE deleted_at IS NULL AND company_id = $1";
    if (search) {
      const term = `%${search}%`;
      params.push(term, term);
      const last = params.length;
      sqlText += ` AND (LOWER(name) LIKE LOWER($${last - 1}) OR LOWER(description) LIKE LOWER($${last}))`;
    }
    sqlText += " ORDER BY name ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async findProduct(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar produto do catalogo");
    const { rows } = await db.query(
      "SELECT * FROM products WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL",
      [id, scope],
    );
    return rows[0] || null;
  },

  async createProduct(data) {
    const scope = requireCompanyId(data.company_id, "criar produto do catalogo");
    const { rows } = await db.query(
      `INSERT INTO products (name, description, price, category, image_url, company_id, tipo)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [
        String(data.name || "").trim(),
        data.description || "",
        parseFloat(data.price || 0) || 0,
        data.category || "",
        data.image_url || null,
        scope,
        String(data.tipo || "produzido").trim().toLowerCase() || "produzido",
      ],
    );
    return rows[0];
  },

  async updateProduct(id, companyId, data) {
    const scope = requireCompanyId(companyId, "atualizar produto do catalogo");
    const fields = ["name", "description", "price", "category", "image_url", "tipo"];
    const sets = [];
    const params = [];
    fields.forEach((field) => {
      if (data[field] !== undefined) {
        params.push(data[field]);
        sets.push(`${field} = $${params.length}`);
      }
    });
    if (!sets.length) return this.findProduct(id, scope);
    params.push(id, scope);
    await db.query(
      `UPDATE products SET ${sets.join(", ")}, updated_at = GETDATE()
        WHERE id = $${params.length - 1} AND company_id = $${params.length}`,
      params,
    );
    return this.findProduct(id, scope);
  },

  async softDeleteProduct(id, companyId) {
    const scope = requireCompanyId(companyId, "remover produto do catalogo");
    const { rowCount } = await db.query(
      "UPDATE products SET deleted_at = GETDATE(), updated_at = GETDATE() WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL",
      [id, scope],
    );
    return rowCount > 0;
  },

  async listCategories(companyId) {
    const scope = requireCompanyId(companyId, "listar categorias");
    const { rows } = await db.query(
      "SELECT * FROM categories WHERE company_id = $1 ORDER BY name ASC",
      [scope],
    );
    return rows;
  },

  async createCategory(name, companyId) {
    const scope = requireCompanyId(companyId, "criar categoria");
    const { rows } = await db.query(
      "INSERT INTO categories (name, company_id) VALUES ($1, $2) RETURNING *",
      [String(name || "").trim(), scope],
    );
    return rows[0];
  },

  async updateCategory(id, name, companyId) {
    const scope = requireCompanyId(companyId, "atualizar categoria");
    await db.query(
      "UPDATE categories SET name = $1 WHERE id = $2 AND company_id = $3",
      [String(name || "").trim(), id, scope],
    );
    return { id: parseInt(id, 10), name: String(name || "").trim() };
  },

  async deleteCategory(id, companyId) {
    const scope = requireCompanyId(companyId, "remover categoria");
    const { rowCount } = await db.query(
      "DELETE FROM categories WHERE id = $1 AND company_id = $2",
      [id, scope],
    );
    return rowCount > 0;
  },
};

module.exports = CatalogoRepository;
