const db = require("../../db");

const IntegracaoRepository = {
  async findClienteById(id, tenantId) {
    const params = [id];
    let sqlText = "SELECT * FROM clientes WHERE id = $1 AND deleted_at IS NULL";
    if (tenantId) {
      params.push(tenantId);
      sqlText += " AND tenant_id = $2";
    }
    const { rows } = await db.query(sqlText, params);
    return rows[0] || null;
  },

  async listClientes(tenantId, filters = {}) {
    const params = [];
    let sqlText = "SELECT * FROM clientes WHERE deleted_at IS NULL";

    if (tenantId) {
      params.push(tenantId);
      sqlText += " AND tenant_id = $1";
    }

    if (filters.search) {
      const term = `%${String(filters.search).trim()}%`;
      params.push(term);
      sqlText += ` AND (nome LIKE $${params.length} OR telefone LIKE $${params.length} OR documento LIKE $${params.length} OR email LIKE $${params.length})`;
    }

    if (filters.status) {
      params.push(String(filters.status));
      sqlText += ` AND status = $${params.length}`;
    }

    sqlText += " ORDER BY nome ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async createCliente(data) {
    const { rows } = await db.query(
      `INSERT INTO clientes (
        tenant_id, company_id, codigo, grupo_cliente_id, nome, email, telefone,
        documento, endereco, observacoes, status, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, GETDATE(), GETDATE()) RETURNING *`,
      [
        data.tenant_id ?? data.company_id ?? null,
        data.company_id ?? null,
        data.codigo ?? null,
        data.grupo_cliente_id ?? null,
        data.nome,
        data.email ?? null,
        data.telefone ?? null,
        data.documento ?? null,
        data.endereco ?? null,
        data.observacoes ?? null,
        data.status || "ativo",
      ],
    );
    return rows[0];
  },

  async updateCliente(id, tenantId, data) {
    const fields = [
      "codigo",
      "grupo_cliente_id",
      "nome",
      "email",
      "telefone",
      "documento",
      "endereco",
      "observacoes",
      "status",
    ];

    const sets = [];
    const params = [];

    fields.forEach((field) => {
      if (data[field] !== undefined) {
        params.push(data[field]);
        sets.push(`${field} = $${params.length}`);
      }
    });

    if (!sets.length) {
      return this.findClienteById(id, tenantId);
    }

    params.push(id);
    let sqlText = `UPDATE clientes SET ${sets.join(", ")}, updated_at = GETDATE() WHERE id = $${params.length}`;

    if (tenantId) {
      params.push(tenantId);
      sqlText += ` AND tenant_id = $${params.length}`;
    }

    await db.query(sqlText, params);
    return this.findClienteById(id, tenantId);
  },

  async softDeleteCliente(id, tenantId) {
    const params = [id];
    let sqlText =
      "UPDATE clientes SET deleted_at = GETDATE(), updated_at = GETDATE() WHERE id = $1 AND deleted_at IS NULL";
    if (tenantId) {
      params.push(tenantId);
      sqlText += " AND tenant_id = $2";
    }
    const { rowCount } = await db.query(sqlText, params);
    return rowCount > 0;
  },

  async findClienteByDuplicate(tenantId, data) {
    const documento = data.documento ? String(data.documento).trim() : null;
    if (documento) {
      const { rows } = await db.query(
        "SELECT * FROM clientes WHERE deleted_at IS NULL AND documento = $1 AND tenant_id = $2",
        [documento, tenantId],
      );
      return rows[0] || null;
    }

    const nome = data.nome ? String(data.nome).trim() : null;
    const telefone = data.telefone ? String(data.telefone).trim() : null;
    const email = data.email ? String(data.email).trim() : null;

    if (nome && telefone) {
      const { rows } = await db.query(
        "SELECT * FROM clientes WHERE deleted_at IS NULL AND nome = $1 AND telefone = $2 AND tenant_id = $3",
        [nome, telefone, tenantId],
      );
      return rows[0] || null;
    }

    if (nome && email) {
      const { rows } = await db.query(
        "SELECT * FROM clientes WHERE deleted_at IS NULL AND nome = $1 AND email = $2 AND tenant_id = $3",
        [nome, email, tenantId],
      );
      return rows[0] || null;
    }

    return null;
  },

  async listGruposCliente(tenantId) {
    const params = [];
    let sqlText = "SELECT * FROM grupos_cliente WHERE deleted_at IS NULL";
    if (tenantId) {
      params.push(tenantId);
      sqlText += " AND tenant_id = $1";
    }
    sqlText += " ORDER BY nome ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async createGrupoCliente(data) {
    const { rows } = await db.query(
      "INSERT INTO grupos_cliente (tenant_id, company_id, nome, descricao, status) VALUES ($1, $2, $3, $4, $5) RETURNING *",
      [
        data.tenant_id ?? data.company_id ?? null,
        data.company_id ?? null,
        data.nome,
        data.descricao ?? null,
        data.status || "ativo",
      ],
    );
    return rows[0];
  },
};

module.exports = IntegracaoRepository;
