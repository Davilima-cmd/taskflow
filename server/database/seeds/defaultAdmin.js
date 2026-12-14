/**
 * Seed de bootstrap: empresa + primeiro usuário administrador.
 *
 * Por que existe: num banco novo as migrations criam as tabelas vazias e o
 * único outro seed cria o quadro (boards). Sem empresa/usuário, ninguém
 * loga — e o registro público (POST /api/auth/register) exige exatamente
 * UMA empresa ativa para vincular, então também retorna 409. Ou seja: sem
 * este seed, o primeiro deploy sobe inutilizável.
 *
 * Regras de segurança:
 * - Só roda em banco SEM nenhum usuário (bootstrap de verdade). Com
 *   usuários existentes, é no-op: nunca cria admin extra nem reseta senha,
 *   mesmo que as variáveis continuem definidas no host.
 * - A senha vem de DEFAULT_ADMIN_PASSWORD (painel do host). NÃO há senha
 *   padrão no código: o repositório é público e uma credencial conhecida
 *   seria uma porta aberta no primeiro deploy.
 * - Sem DEFAULT_ADMIN_PASSWORD, avisa alto no log e segue o boot (o
 *   servidor sobe; basta definir a variável e reiniciar para criar o
 *   admin). Senha curta demais aborta o boot com mensagem clara.
 * - A senha nunca é logada.
 *
 * Variáveis:
 * - DEFAULT_ADMIN_PASSWORD (obrigatória no primeiro boot, mín. 8 chars)
 * - DEFAULT_ADMIN_EMAIL    (padrão: admin@redelicias.com.br)
 * - DEFAULT_ADMIN_NAME     (padrão: Administrador Master)
 *
 * A versão anterior deste arquivo nunca era chamada pelo initDb e ainda
 * estava em sintaxe PostgreSQL (ON CONFLICT), incompatível com o SQL
 * Server oficial do produto.
 */

const DEFAULT_ADMIN_EMAIL = "admin@redelicias.com.br";
const DEFAULT_ADMIN_NAME = "Administrador Master";
const MIN_PASSWORD_LENGTH = 8;

async function defaultHashPassword(password) {
  // Require preguiçoso: bcrypt é dependência do server/ (instalada no host
  // da API), mas não da raiz — o CI roda os testes sem ele. Os testes
  // injetam `hashPassword` e nunca carregam o módulo nativo.
  const bcrypt = require("bcrypt");
  return bcrypt.hash(password, 10);
}

/**
 * @param {{query: Function}} db
 * @param {{env?: object, hashPassword?: Function, log?: Function}} [options]
 * @returns {Promise<{created: boolean, reason?: string, email?: string}>}
 */
async function run({ query }, options = {}) {
  const env = options.env || process.env;
  const log = options.log || ((msg) => console.log(msg));
  const warn = options.warn || ((msg) => console.warn(msg));

  const usersResult = await query("SELECT COUNT(*) AS total FROM users");
  const totalUsers = Number(
    usersResult.rows && usersResult.rows[0] ? usersResult.rows[0].total : 0,
  );
  if (totalUsers > 0) {
    return { created: false, reason: "ja-existem-usuarios" };
  }

  const email = String(env.DEFAULT_ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL)
    .trim()
    .toLowerCase();
  const name = String(env.DEFAULT_ADMIN_NAME || DEFAULT_ADMIN_NAME).trim();
  const password = String(env.DEFAULT_ADMIN_PASSWORD || "");

  if (!password) {
    warn(
      "[seed admin] Banco sem usuários e DEFAULT_ADMIN_PASSWORD não definida: " +
        "nenhum administrador foi criado e o login ficará impossível. " +
        "Defina DEFAULT_ADMIN_PASSWORD (e opcionalmente DEFAULT_ADMIN_EMAIL) " +
        "no painel do host e reinicie a API.",
    );
    return { created: false, reason: "sem-senha" };
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(
      `DEFAULT_ADMIN_PASSWORD precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`,
    );
  }

  // Empresa: reaproveita se já existir exatamente uma; cria a padrão se
  // não houver nenhuma; com várias e nenhum usuário, não adivinha.
  const companiesResult = await query(
    "SELECT id FROM companies WHERE deleted_at IS NULL ORDER BY id",
  );
  const companies = companiesResult.rows || [];
  let companyId;
  if (companies.length === 1) {
    companyId = companies[0].id;
  } else if (companies.length === 0) {
    const inserted = await query(
      `INSERT INTO companies
         (trade_name, legal_name, cnpj, email, [plan], status, primary_color)
       OUTPUT INSERTED.id
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        "Red'elicias",
        "Red'elicias Alimentos LTDA",
        "00000000000191",
        email,
        "ENTERPRISE",
        "ACTIVE",
        "#f43f5e",
      ],
    );
    companyId = inserted.rows[0].id;
    log(`[seed admin] Empresa inicial criada (id ${companyId}).`);
  } else {
    warn(
      "[seed admin] Várias empresas e nenhum usuário: não vou adivinhar a " +
        "empresa do administrador. Crie o usuário manualmente.",
    );
    return { created: false, reason: "empresas-ambiguas" };
  }

  const hashPassword = options.hashPassword || defaultHashPassword;
  const passwordHash = await hashPassword(password);

  await query(
    `INSERT INTO users
       (name, email, password_hash, role, is_admin, company_id, is_active, email_verified)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [name, email, passwordHash, "ADMIN", 1, companyId, 1, 1],
  );

  log(
    `[seed admin] Administrador inicial criado: ${email} ` +
      "(senha = DEFAULT_ADMIN_PASSWORD definida no host; " +
      "pode remover a variável depois do primeiro login).",
  );
  return { created: true, email };
}

module.exports = { name: "defaultAdmin", run };
