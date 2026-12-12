// Reconciliação: `bcrypt` (não `bcryptjs`) — as APIs hash/compare são
// compatíveis e `bcrypt` já é dependência declarada do servidor (o
// `auth.js` usa `bcrypt`); hashes existentes continuam legíveis.
// `bcryptjs` segue em server/package.json/lockfile até o Davi rodar
// `npm uninstall bcryptjs pg express-session` (ver PR #1).
const bcrypt = require("bcrypt");
const UsuariosRepository = require("./repository");

function normalizeUsuarioPayload(payload = {}) {
  const name = String(payload.name || "").trim();
  const email = String(payload.email || "")
    .trim()
    .toLowerCase();
  const role = String(payload.role || payload.access_role || "VENDEDOR")
    .trim()
    .toUpperCase();
  const isAdmin =
    payload.is_admin !== undefined
      ? Number(payload.is_admin) === 1 ||
        String(payload.is_admin).toLowerCase() === "true"
      : role === "ADMIN";

  return {
    name,
    email,
    role,
    is_admin: isAdmin ? 1 : 0,
    phone: String(payload.phone || "").replace(/\D/g, "") || "",
    password: payload.password || undefined,
    color: payload.color || undefined,
  };
}

function buildResumoUsuarios({
  total = 0,
  ativos = 0,
  suspensos = 0,
  admins = 0,
} = {}) {
  return {
    total: Number(total || 0),
    ativos: Number(ativos || 0),
    suspensos: Number(suspensos || 0),
    admins: Number(admins || 0),
    disponiveis: Number(ativos || 0),
  };
}

const UsuariosService = {
  async list(user) {
    return UsuariosRepository.list(user.company_id || null);
  },

  async create(user, payload) {
    const name = String(payload.name || "").trim();
    const email = String(payload.email || "")
      .trim()
      .toLowerCase();
    const password = String(payload.password || "");
    if (!name || !email || !password) {
      throw Object.assign(new Error("Nome, e-mail e senha s?o obrigatorios."), {
        statusCode: 400,
      });
    }
    const existing = await UsuariosRepository.findByEmail(email);
    if (existing) {
      throw Object.assign(new Error("J? existe uma conta com esse e-mail."), {
        statusCode: 409,
      });
    }
    const hash = await bcrypt.hash(password, 10);
    return UsuariosRepository.create(
      {
        name,
        email,
        password: undefined,
        phone: payload.phone,
        company_id: user.company_id || null,
        role: String(payload.role || "VENDEDOR").toUpperCase(),
        limit_date: payload.limit_date,
      },
      hash,
    );
  },

  async update(user, id, payload) {
    const target = await UsuariosRepository.find(id, user.company_id || null);
    if (!target) {
      throw Object.assign(new Error("Usu?rio n?o encontrado."), {
        statusCode: 404,
      });
    }
    let hash = null;
    if (payload.password) {
      hash = await bcrypt.hash(String(payload.password), 10);
    }
    const data = {
      name: payload.name,
      email: payload.email,
      password: undefined,
      phone: payload.phone,
      limit_date: payload.limit_date,
      color: payload.color,
      avatar_url: payload.avatar_url,
      role: payload.role,
      is_admin: payload.is_admin,
      company_id: user.company_id || null,
    };
    if (payload.email !== undefined) {
      data.email = String(payload.email).trim().toLowerCase();
    }
    return UsuariosRepository.update(id, data, hash);
  },

  async toggleStatus(user, id) {
    const updated = await UsuariosRepository.toggleSuspended(
      id,
      user.company_id || null,
    );
    if (!updated) {
      throw Object.assign(new Error("Usu?rio n?o encontrado."), {
        statusCode: 404,
      });
    }
    return updated;
  },

  async remove(user, id) {
    if (Number(id) === Number(user.id)) {
      throw Object.assign(new Error("N?o pode eliminar o pr?prio usu?rio."), {
        statusCode: 400,
      });
    }
    const ok = await UsuariosRepository.softDelete(id, user.company_id || null);
    if (!ok) {
      throw Object.assign(new Error("Usu?rio n?o encontrado."), {
        statusCode: 404,
      });
    }
    return { ok: true };
  },

  async updateProfile(user, payload) {
    const data = {
      name:
        payload.name !== undefined ? String(payload.name).trim() : undefined,
      phone:
        payload.phone !== undefined ? String(payload.phone).trim() : undefined,
      color: payload.color !== undefined ? payload.color : undefined,
      avatar_url:
        payload.avatar_url !== undefined ? payload.avatar_url : undefined,
      company_id: user.company_id || null,
    };
    return UsuariosRepository.update(user.id, data, null);
  },

  async changePassword(user, payload) {
    const currentPassword = String(payload.current_password || "");
    const newPassword = String(payload.new_password || "");
    if (!currentPassword || !newPassword) {
      throw Object.assign(new Error("Ingrese a senha atual e a nova."), {
        statusCode: 400,
      });
    }
    if (newPassword.length < 6) {
      throw Object.assign(
        new Error("A nova senha deve ter ao menos 6 caracteres."),
        { statusCode: 400 },
      );
    }
    const target = await UsuariosRepository.find(
      user.id,
      user.company_id || null,
    );
    const hash = target.password_hash || target.password || "";
    const isValid =
      hash.startsWith("$") && (await bcrypt.compare(currentPassword, hash));
    if (!isValid) {
      throw Object.assign(new Error("Senha atual incorreta."), {
        statusCode: 400,
      });
    }
    const newHash = await bcrypt.hash(newPassword, 10);
    await UsuariosRepository.update(
      user.id,
      { company_id: user.company_id || null },
      newHash,
    );
    return { ok: true, message: "Senha atualizada." };
  },
};

module.exports = {
  ...UsuariosService,
  normalizeUsuarioPayload,
  buildResumoUsuarios,
};
