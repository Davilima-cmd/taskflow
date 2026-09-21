const db = require('../../../db');

const FornecedorRepository = {
  /**
   * Create a new fornecedor (polimórfico insert into grupos + grupo_fornecedor)
   * @param {Object} data - { nome, cnpj, contato_principal, categoria, company_id }
   * @returns {Object} - { id, grupo_id, nome, cnpj, ... }
   */
  async create(data) {
    const {
      nome,
      cnpj,
      contato_principal,
      categoria,
      company_id,
    } = data;

    if (!nome || !company_id) {
      throw new Error('nome and company_id are required');
    }

    try {
      // Insert into grupos (base table)
      const grupoResult = await db.query(
        `INSERT INTO grupos (tipo, nome, company_id)
         OUTPUT inserted.id
         VALUES ('FORNECEDOR', @nome, @company_id)`,
        { nome, company_id }
      );

      const grupo_id = grupoResult.recordset[0].id;

      // Insert into grupo_fornecedor (specialized table)
      await db.query(
        `INSERT INTO grupo_fornecedor (grupo_id, cnpj, contato_principal, categoria)
         VALUES (@grupo_id, @cnpj, @contato_principal, @categoria)`,
        { grupo_id, cnpj, contato_principal, categoria }
      );

      // Return full record
      return this.getById(grupo_id, company_id);
    } catch (err) {
      if (err.message && err.message.includes('UNIQUE')) {
        throw Object.assign(
          new Error(`Fornecedor '${nome}' já existe nesta empresa.`),
          { statusCode: 409 }
        );
      }
      throw err;
    }
  },

  /**
   * Get fornecedor by grupo_id
   * @param {number} grupo_id
   * @param {number} company_id - For isolation
   * @returns {Object} - { id, grupo_id, tipo, nome, cnpj, contato_principal, categoria, created_at, ... }
   */
  async getById(grupo_id, company_id) {
    const result = await db.query(
      `SELECT 
         g.id AS grupo_id,
         g.tipo,
         g.nome,
         g.company_id,
         g.created_at,
         g.updated_at,
         gf.id,
         gf.cnpj,
         gf.contato_principal,
         gf.categoria
       FROM grupos g
       LEFT JOIN grupo_fornecedor gf ON g.id = gf.grupo_id
       WHERE g.id = @grupo_id
         AND g.company_id = @company_id
         AND g.deleted_at IS NULL`,
      { grupo_id, company_id }
    );

    if (!result.recordset || !result.recordset.length) {
      return null;
    }

    const row = result.recordset[0];
    return {
      grupo_id: row.grupo_id,
      tipo: row.tipo,
      nome: row.nome,
      cnpj: row.cnpj,
      contato_principal: row.contato_principal,
      categoria: row.categoria,
      company_id: row.company_id,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  },

  /**
   * List all fornecedores for a company
   * @param {number} company_id
   * @param {Object} options - { search, skip, limit }
   * @returns {Array} - List of fornecedores
   */
  async list(company_id, options = {}) {
    const { search = '', skip = 0, limit = 50 } = options;

    let query = `SELECT 
                   g.id AS grupo_id,
                   g.tipo,
                   g.nome,
                   g.company_id,
                   g.created_at,
                   g.updated_at,
                   gf.id,
                   gf.cnpj,
                   gf.contato_principal,
                   gf.categoria
                 FROM grupos g
                 LEFT JOIN grupo_fornecedor gf ON g.id = gf.grupo_id
                 WHERE g.company_id = @company_id
                   AND g.tipo = 'FORNECEDOR'
                   AND g.deleted_at IS NULL`;

    const params = { company_id, skip, limit };

    if (search && search.trim()) {
      query += ` AND (g.nome LIKE @search OR gf.cnpj LIKE @search)`;
      params.search = `%${search}%`;
    }

    query += ` ORDER BY g.created_at DESC
              OFFSET @skip ROWS
              FETCH NEXT @limit ROWS ONLY`;

    const result = await db.query(query, params);

    return (result.recordset || []).map((row) => ({
      grupo_id: row.grupo_id,
      tipo: row.tipo,
      nome: row.nome,
      cnpj: row.cnpj,
      contato_principal: row.contato_principal,
      categoria: row.categoria,
      company_id: row.company_id,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
  },

  /**
   * Count fornecedores (for pagination)
   * @param {number} company_id
   * @param {string} search - Optional search filter
   * @returns {number}
   */
  async count(company_id, search = '') {
    let query = `SELECT COUNT(*) AS cnt FROM grupos g
                 WHERE g.company_id = @company_id
                   AND g.tipo = 'FORNECEDOR'
                   AND g.deleted_at IS NULL`;

    const params = { company_id };

    if (search && search.trim()) {
      query += ` AND (g.nome LIKE @search OR g.id IN (
                   SELECT gf.grupo_id FROM grupo_fornecedor gf
                   WHERE gf.cnpj LIKE @search
                 ))`;
      params.search = `%${search}%`;
    }

    const result = await db.query(query, params);
    return result.recordset[0].cnt || 0;
  },

  /**
   * Update fornecedor
   * @param {number} grupo_id
   * @param {number} company_id - For isolation
   * @param {Object} updates - { nome?, cnpj?, contato_principal?, categoria? }
   * @returns {Object} - Updated record
   */
  async update(grupo_id, company_id, updates) {
    const { nome, cnpj, contato_principal, categoria } = updates;

    const existing = await this.getById(grupo_id, company_id);
    if (!existing) {
      return null;
    }

    try {
      // Update grupos (nome only)
      if (nome !== undefined) {
        await db.query(
          `UPDATE grupos SET nome = @nome, updated_at = GETDATE()
           WHERE id = @grupo_id AND company_id = @company_id`,
          { nome, grupo_id, company_id }
        );
      }

      // Update grupo_fornecedor (cnpj, contato, categoria)
      const updateFields = [];
      const params = { grupo_id };

      if (cnpj !== undefined) {
        updateFields.push('cnpj = @cnpj');
        params.cnpj = cnpj;
      }
      if (contato_principal !== undefined) {
        updateFields.push('contato_principal = @contato_principal');
        params.contato_principal = contato_principal;
      }
      if (categoria !== undefined) {
        updateFields.push('categoria = @categoria');
        params.categoria = categoria;
      }

      if (updateFields.length > 0) {
        updateFields.push('updated_at = GETDATE()');
        await db.query(
          `UPDATE grupo_fornecedor SET ${updateFields.join(', ')}
           WHERE grupo_id = @grupo_id`,
          params
        );
      }

      return this.getById(grupo_id, company_id);
    } catch (err) {
      if (err.message && err.message.includes('UNIQUE')) {
        throw Object.assign(
          new Error('Fornecedor com este CNPJ já existe nesta empresa.'),
          { statusCode: 409 }
        );
      }
      throw err;
    }
  },

  /**
   * Soft delete fornecedor
   * @param {number} grupo_id
   * @param {number} company_id - For isolation
   * @returns {boolean}
   */
  async delete(grupo_id, company_id) {
    const result = await db.query(
      `UPDATE grupos SET deleted_at = GETDATE(), updated_at = GETDATE()
       WHERE id = @grupo_id AND company_id = @company_id AND deleted_at IS NULL`,
      { grupo_id, company_id }
    );

    return (result.rowsAffected && result.rowsAffected[0] > 0) || false;
  },
};

module.exports = FornecedorRepository;
