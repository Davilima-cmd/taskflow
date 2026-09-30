const db = require("../../db");
const { requireCompanyId } = require("../../utils/tenant");

// ?????????????????????????????????????????????????????????????????????????
// ?? MODULO USUARIOS ? Auth & perfis (sempre por empresa)
// Isolamento: fail-closed. Sem company_id a operacao e recusada.
// ?????????????????????????????????????????????????????????????????????????
const UsuariosRepository = {
  async list(companyId) {
    const scope = requireCompanyId(companyId, "listar usuarios");
    const { rows } = await db.query(
      `SELECT id, name, email, color,
        COALESCE(is_admin, 0) AS is_admin,
        COALESCE(role, CASE WHEN COALESCE(is_admin,0) = 1 THEN 'ADMIN' ELSE 'VENDEDOR' END) AS role,
        COALESCE(is_suspended, 0) AS is_suspended, limit_date, company_id,
        phone, avatar_url, created_at, updated_at
      FROM users
      WHERE deleted_at IS NULL AND company_id = $1
      ORDER BY name ASC`,
      [scope],
    );
    return rows;
  },

  async findByEmail(email) {
    const { rows } = await db.query(
      "SELECT * FROM users WHERE email = $1 AND deleted_at IS NULL",
      [email],
    );
    return rows[0] || null;
  },

  async find(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar usuario");
    const { rows } = await db.query(
      "SELECT * FROM users WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL",
      [id, scope],
    );
    return rows[0] || null;
  },

  async create(data, passwordHash) {
    const scope = requireCompanyId(data.company_id, "criar usuario");
    const { rows } = await db.query(
      `INSERT INTO users (name, email, password_hash, color, role, is_admin, limit_date, company_id, phone)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id, name, email, role, is_admin, company_id`,
      [
        String(data.name || "").trim(),
        String(data.email || "").trim().toLowerCase(),
        passwordHash,
        `#${Math.floor(Math.random() * 16777215).toString(16).padStart(6, "0")}`,
        data.role || "VENDEDOR",
        data.role === "ADMIN" ? 1 : 0,
        data.limit_date || "2999-12-31",
        scope,
        data.phone || "",
      ],
    );
    return rows[0];
  },

  async update(id, data, passwordHash) {
    const scope = requireCompanyId(data.company_id, "atualizar usuario");
    const sets = [];
    const params = [];
    if (passwordHash) {
      params.push(passwordHash);
      sets.push(`password_hash = $${params.length}`);
    }
    ["name", "email", "role", "is_admin", "limit_date", "phone", "color", "avatar_url"].forEach(
      (field) => {
        if (data[field] !== undefined) {
          params.push(data[field]);
          sets.push(`${field} = $${params.length}`);
        }
      },
    );
    if (!sets.length) return this.find(id, scope);
    params.push(id, scope);
    await db.query(
      `UPDATE users SET ${sets.join(", ")}, updated_at = GETDATE()
        WHERE id = $${params.length - 1} AND company_id = $${params.length}`,
      params,
    );
    return this.find(id, scope);
  },

  async toggleSuspended(id, companyId) {
    const scope = requireCompanyId(companyId, "alterar status do usuario");
    const { rows } = await db.query(
      `UPDATE users
          SET is_suspended = (CASE WHEN COALESCE(is_suspended,0) = 1 THEN 0 ELSE 1 END),
              updated_at = GETDATE()
        WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL
        RETURNING id, is_suspended, updated_at`,
      [id, scope],
    );
    return rows[0] || null;
  },

  async softDelete(id, companyId) {
    const scope = requireCompanyId(companyId, "remover usuario");
    const { rows } = await db.query(
      `UPDATE users SET deleted_at = GETDATE(), updated_at = GETDATE()
        WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL
        RETURNING id`,
      [id, scope],
    );
    return rows.length > 0;
  },
};

module.exports = UsuariosRepository;
