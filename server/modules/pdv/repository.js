const db = require("../../db");

// ?????????????????????????????????????????????????????????????????????????
// ?? M?DULO PDV ? Ponto de Venda / Caixa
// ?????????????????????????????????????????????????????????????????????????
const PdvRepository = {
  async products(companyId) {
    const params = [];
    let sqlText =
      "SELECT id, name, price, category, image_url, description FROM products WHERE deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $1";
    }
    sqlText += " ORDER BY name ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async customers(companyId, search = null) {
    const params = [];
    let sqlText =
      "SELECT * FROM customers WHERE deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $1";
    }
    if (search) {
      const term = `%${search}%`;
      params.push(term, term);
      const last = params.length;
      sqlText += ` AND (name LIKE $${last - 1} OR phone LIKE $${last})`;
    }
    sqlText += " ORDER BY name ASC LIMIT 20";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async createCustomer(data) {
    const { rows } = await db.query(
      `INSERT INTO customers (name, phone, email, notes, company_id)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [
        String(data.name || "").trim(),
        data.phone || "",
        data.email || "",
        data.notes || "",
        data.company_id,
      ],
    );
    return rows[0];
  },

  async sellers(companyId) {
    const params = [];
    let sqlText =
      "SELECT id, name, commission_rate FROM sellers WHERE deleted_at IS NULL AND is_active = 1";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $1";
    }
    sqlText += " ORDER BY name ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async dailySummary(companyId) {
    const params = [new Date().toISOString().slice(0, 10)];
    let clause = "";
    if (companyId) {
      params.push(companyId);
      clause = " AND company_id = $2";
    }
    const { rows } = await db.query(
      `SELECT COALESCE(SUM(valor_total),0) AS total, COUNT(id) AS count
       FROM tasks
       WHERE DATE(created_at) = $1 AND deleted_at IS NULL AND source = 'pdv'${clause}`,
      params,
    );
    return rows[0] || { total: 0, count: 0 };
  },
};

module.exports = PdvRepository;
