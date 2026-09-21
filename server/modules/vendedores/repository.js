const db = require("../../db");

// ?????????????????????????????????????????????????????????????????????????
// ????? M?DULO VENDEDORES ? Cadastro + Comisiones / Ventas por vendedor
// ?????????????????????????????????????????????????????????????????????????
const VendedoresRepository = {
  async list(companyId, activeOnly = false) {
    const params = [];
    let sqlText = "SELECT * FROM sellers WHERE deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $1";
    }
    if (activeOnly) {
      params.push(1);
      sqlText += ` AND is_active = $${params.length}`;
    }
    sqlText += " ORDER BY name ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async find(id, companyId) {
    const params = [id];
    let sqlText =
      "SELECT * FROM sellers WHERE id = $1 AND deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $2";
    }
    const { rows } = await db.query(sqlText, params);
    return rows[0] || null;
  },

  async create(data) {
    const { rows } = await db.query(
      `INSERT INTO sellers (user_id, name, phone, email, commission_rate, is_active, company_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [
        data.user_id || null,
        String(data.name || "").trim(),
        data.phone || "",
        data.email || "",
        parseFloat(data.commission_rate || 0) || 0,
        data.is_active === undefined || data.is_active ? 1 : 0,
        data.company_id,
      ],
    );
    return rows[0];
  },

  async update(id, data) {
    const fields = ["user_id", "name", "phone", "email", "commission_rate", "is_active"];
    const sets = [];
    const params = [];
    fields.forEach((field) => {
      if (data[field] !== undefined) {
        params.push(data[field]);
        sets.push(`${field} = $${params.length}`);
      }
    });
    if (!sets.length) return this.find(id, data.company_id);
    params.push(id);
    let sqlText =
      `UPDATE sellers SET ${sets.join(", ")}, updated_at = GETDATE() WHERE id = $${params.length}`;
    if (data.company_id) {
      params.push(data.company_id);
      sqlText += ` AND company_id = $${params.length}`;
    }
    await db.query(sqlText, params);
    return this.find(id, data.company_id);
  },

  async softDelete(id, companyId) {
    const params = [id];
    let sqlText =
      "UPDATE sellers SET deleted_at = GETDATE() WHERE id = $1 AND deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $2";
    }
    const { rowCount } = await db.query(sqlText, params);
    return rowCount > 0;
  },

  async salesSummary(companyId) {
    const params = [];
    let where = "t.deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      where += " AND t.company_id = $1";
    }
    const { rows } = await db.query(
      `SELECT s.id, s.name, s.commission_rate, COUNT(t.id) AS total_orders,
              COALESCE(SUM(t.valor_total), 0) AS total_sales
       FROM sellers s
       LEFT JOIN tasks t ON t.seller_id = s.id AND t.deleted_at IS NULL
       WHERE s.deleted_at IS NULL ${where.includes("t.company_id") ? "AND s.company_id = $1" : ""}
       GROUP BY s.id, s.name, s.commission_rate
       ORDER BY total_sales DESC`,
      params,
    );
    return rows;
  },
};

module.exports = VendedoresRepository;
