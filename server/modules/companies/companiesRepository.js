const { query } = require('../../database/connection/connection');

class CompaniesRepository {
  // 📋 Listar todas as empresas ativas (exclui soft-deleted)
  async findAll() {
    const { rows } = await query(
      'SELECT * FROM companies WHERE deleted_at IS NULL ORDER BY id DESC'
    );
    return rows;
  }

  // 🔍 Buscar empresa por ID
  async findById(id) {
    const { rows } = await query(
      'SELECT * FROM companies WHERE id = $1 AND deleted_at IS NULL',
      [id]
    );
    return rows[0] || null;
  }

  // 🔍 Buscar empresa por CNPJ
  async findByCnpj(cnpj) {
    if (!cnpj) return null;
    const { rows } = await query(
      'SELECT * FROM companies WHERE cnpj = $1 AND deleted_at IS NULL',
      [cnpj]
    );
    return rows[0] || null;
  }

  // 🔍 Buscar empresa por E-mail
  async findByEmail(email) {
    if (!email) return null;
    const { rows } = await query(
      'SELECT * FROM companies WHERE email = $1 AND deleted_at IS NULL',
      [email]
    );
    return rows[0] || null;
  }

  // ➕ Criar nova empresa
  async create(data) {
    const {
      trade_name,
      legal_name,
      cnpj,
      email,
      phone,
      whatsapp,
      state_registration,
      municipal_registration,
      zip_code,
      street,
      number,
      district,
      city,
      state,
      logo_url,
      primary_color,
      secondary_color,
      plan,
      status,
    } = data;

    const sqlQuery = `
      INSERT INTO companies (
        trade_name,
        legal_name,
        cnpj,
        email,
        phone,
        whatsapp,
        state_registration,
        municipal_registration,
        zip_code,
        street,
        number,
        district,
        city,
        state,
        logo_url,
        primary_color,
        secondary_color,
        plan,
        status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
      RETURNING *
    `;

    const values = [
      trade_name,
      legal_name || trade_name,
      cnpj,
      email,
      phone || null,
      whatsapp || null,
      state_registration || null,
      municipal_registration || null,
      zip_code || null,
      street || null,
      number || null,
      district || null,
      city || null,
      state || null,
      logo_url || null,
      primary_color || '#f43f5e',
      secondary_color || null,
      plan || 'FREE',
      status || 'ACTIVE',
    ];

    const { rows } = await query(sqlQuery, values);
    return rows[0];
  }

  // ✏️ Atualizar dados da empresa (usando COALESCE para preservar valores existentes)
  async update(id, data) {
    const {
      trade_name,
      legal_name,
      cnpj,
      email,
      phone,
      whatsapp,
      state_registration,
      municipal_registration,
      zip_code,
      street,
      number,
      district,
      city,
      state,
      logo_url,
      primary_color,
      secondary_color,
      plan,
      status,
    } = data;

    const sqlQuery = `
      UPDATE companies 
      SET 
        trade_name = COALESCE($1, trade_name),
        legal_name = COALESCE($2, legal_name),
        cnpj = COALESCE($3, cnpj),
        email = COALESCE($4, email),
        phone = COALESCE($5, phone),
        whatsapp = COALESCE($6, whatsapp),
        state_registration = COALESCE($7, state_registration),
        municipal_registration = COALESCE($8, municipal_registration),
        zip_code = COALESCE($9, zip_code),
        street = COALESCE($10, street),
        number = COALESCE($11, number),
        district = COALESCE($12, district),
        city = COALESCE($13, city),
        state = COALESCE($14, state),
        logo_url = COALESCE($15, logo_url),
        primary_color = COALESCE($16, primary_color),
        secondary_color = COALESCE($17, secondary_color),
        plan = COALESCE($18, plan),
        status = COALESCE($19, status),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $20 AND deleted_at IS NULL
      RETURNING *
    `;

    const values = [
      trade_name || null,
      legal_name || null,
      cnpj || null,
      email || null,
      phone || null,
      whatsapp || null,
      state_registration || null,
      municipal_registration || null,
      zip_code || null,
      street || null,
      number || null,
      district || null,
      city || null,
      state || null,
      logo_url || null,
      primary_color || null,
      secondary_color || null,
      plan || null,
      status || null,
      id,
    ];

    const { rows } = await query(sqlQuery, values);
    return rows[0] || null;
  }

  // 🗑️ Soft Delete (Marca data de exclusão)
  async delete(id) {
    const { rows } = await query(
      `UPDATE companies 
       SET deleted_at = CURRENT_TIMESTAMP, status = 'INACTIVE' 
       WHERE id = $1 AND deleted_at IS NULL 
       RETURNING *`,
      [id]
    );
    return rows[0] || null;
  }
}

module.exports = new CompaniesRepository();
