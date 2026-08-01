const pool = require('../../database/connection/connection');

class CompaniesRepository {
  async findAll() {
    const { rows } = await pool.query(
      'SELECT * FROM companies ORDER BY id DESC'
    );
    return rows;
  }

  async findById(id) {
    const { rows } = await pool.query(
      'SELECT * FROM companies WHERE id = $1',
      [id]
    );
    return rows[0] || null;
  }

  async findByCnpj(cnpj) {
    if (!cnpj) return null;
    const { rows } = await pool.query(
      'SELECT * FROM companies WHERE cnpj = $1',
      [cnpj]
    );
    return rows[0] || null;
  }

  async create(data) {
    const {
      name,
      trade_name,
      cnpj,
      logo_url,
      phone,
      email,
      plan,
      status,
      theme_color,
    } = data;

    const query = `
      INSERT INTO companies (name, trade_name, cnpj, logo_url, phone, email, plan, status, theme_color)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `;

    const values = [
      name,
      trade_name || null,
      cnpj || null,
      logo_url || null,
      phone || null,
      email || null,
      plan || 'FREE',
      status || 'ACTIVE',
      theme_color || '#f43f5e',
    ];

    const { rows } = await pool.query(query, values);
    return rows[0];
  }

  async update(id, data) {
    const {
      name,
      trade_name,
      cnpj,
      logo_url,
      phone,
      email,
      plan,
      status,
      theme_color,
    } = data;

    const query = `
      UPDATE companies 
      SET name = $1,
          trade_name = $2,
          cnpj = $3,
          logo_url = $4,
          phone = $5,
          email = $6,
          plan = $7,
          status = $8,
          theme_color = $9,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = $10
      RETURNING *
    `;

    const values = [
      name,
      trade_name || null,
      cnpj || null,
      logo_url || null,
      phone || null,
      email || null,
      plan || 'FREE',
      status || 'ACTIVE',
      theme_color || '#f43f5e',
      id,
    ];

    const { rows } = await pool.query(query, values);
    return rows[0] || null;
  }

  async delete(id) {
    const { rows } = await pool.query(
      'DELETE FROM companies WHERE id = $1 RETURNING *',
      [id]
    );
    return rows[0] || null;
  }
}

module.exports = new CompaniesRepository();
