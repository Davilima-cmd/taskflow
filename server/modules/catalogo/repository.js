const db = require("../../db");

// ?????????????????????????????????????????????????????????????????????????
// ?? M?DULO CAT?LOGO ? Productos y Servicios (Cat?logo centralizado)
// ?????????????????????????????????????????????????????????????????????????
const CatalogoRepository = {
  async listProducts(companyId, search = null) {
    const params = [];
    let sqlText =
      "SELECT * FROM products WHERE deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $1";
    }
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
    const params = [id];
    let sqlText =
      "SELECT * FROM products WHERE id = $1 AND deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $2";
    }
    const { rows } = await db.query(sqlText, params);
    return rows[0] || null;
  },

  async createProduct(data) {
    const { rows } = await db.query(
      `INSERT INTO products (name, description, price, category, image_url, company_id)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [
        String(data.name || "").trim(),
        data.description || "",
        parseFloat(data.price || 0) || 0,
        data.category || "",
        data.image_url || null,
        data.company_id,
      ],
    );
    return rows[0];
  },

  async updateProduct(id, data) {
    const fields = [
      "name", "description", "price", "category", "image_url",
    ];
    const sets = [];
    const params = [];
    fields.forEach((field) => {
      if (data[field] !== undefined) {
        params.push(data[field]);
        sets.push(`${field} = $${params.length}`);
      }
    });
    if (!sets.length) return this.findProduct(id, data.company_id);
    params.push(id);
    let sqlText =
      `UPDATE products SET ${sets.join(", ")}, updated_at = GETDATE() WHERE id = $${params.length}`;
    if (data.company_id) {
      params.push(data.company_id);
      sqlText += ` AND company_id = $${params.length}`;
    }
    await db.query(sqlText, params);
    return this.findProduct(id, data.company_id);
  },

  async softDeleteProduct(id, companyId) {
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

  async listCategories(companyId) {
    const params = [];
    let sqlText = "SELECT * FROM categories WHERE 1=1";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $1";
    }
    sqlText += " ORDER BY name ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async createCategory(name, companyId) {
    const { rows } = await db.query(
      "INSERT INTO categories (name, company_id) VALUES ($1, $2) RETURNING *",
      [String(name || "").trim(), companyId],
    );
    return rows[0];
  },

  async updateCategory(id, name, companyId) {
    const params = [String(name || "").trim(), id];
    let sqlText =
      "UPDATE categories SET name = $1 WHERE id = $2";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $3";
    }
    await db.query(sqlText, params);
    return { id: parseInt(id, 10), name: String(name || "").trim() };
  },

  async deleteCategory(id, companyId) {
    const params = [id];
    let sqlText = "DELETE FROM categories WHERE id = $1";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $2";
    }
    const { rowCount } = await db.query(sqlText, params);
    return rowCount > 0;
  },
};

module.exports = CatalogoRepository;
