const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

// Primeiro boot em banco novo (deploy Render + Azure SQL free):
// - seed de admin cria empresa + administrador só com senha via env;
// - retry de conexão reconhece o 40613 do banco pausado;
// - rota /health existe para o health check do host.

const defaultAdmin = require("../server/database/seeds/defaultAdmin");
const db = require("../server/db");

function fakeDb({ totalUsers = 0, companies = [] } = {}) {
  const calls = [];
  const query = async (sqlText, params) => {
    calls.push({ sqlText, params });
    if (/COUNT\(\*\) AS total FROM users/i.test(sqlText)) {
      return { rows: [{ total: totalUsers }] };
    }
    if (/SELECT id FROM companies/i.test(sqlText)) {
      return { rows: companies };
    }
    if (/INSERT INTO companies/i.test(sqlText)) {
      return { rows: [{ id: 42 }] };
    }
    if (/INSERT INTO users/i.test(sqlText)) {
      return { rows: [] };
    }
    throw new Error(`query inesperada no fake: ${sqlText}`);
  };
  return { query, calls };
}

const silent = { log: () => {}, warn: () => {} };
const fakeHash = async (password) => `hash(${password.length})`;

test("seed admin: banco novo + senha via env cria empresa e admin", async () => {
  const { query, calls } = fakeDb();
  const result = await defaultAdmin.run(
    { query },
    {
      env: { DEFAULT_ADMIN_PASSWORD: "senha-de-teste-123" },
      hashPassword: fakeHash,
      ...silent,
    },
  );
  assert.strictEqual(result.created, true);
  assert.strictEqual(result.email, "admin@redelicias.com.br");
  const insertUser = calls.find((c) => /INSERT INTO users/i.test(c.sqlText));
  assert.ok(insertUser, "deveria inserir o usuário admin");
  // senha vai hasheada, nunca em texto puro
  assert.ok(!JSON.stringify(insertUser.params).includes("senha-de-teste-123"));
  assert.strictEqual(insertUser.params[3], "ADMIN");
  assert.strictEqual(insertUser.params[5], 42); // company_id da empresa criada
});

test("seed admin: sem DEFAULT_ADMIN_PASSWORD não cria ninguém (sem senha padrão)", async () => {
  const { query, calls } = fakeDb();
  const result = await defaultAdmin.run(
    { query },
    { env: {}, hashPassword: fakeHash, ...silent },
  );
  assert.strictEqual(result.created, false);
  assert.strictEqual(result.reason, "sem-senha");
  assert.ok(!calls.some((c) => /INSERT INTO/i.test(c.sqlText)));
});

test("seed admin: com usuários existentes é no-op (não reseta senha)", async () => {
  const { query, calls } = fakeDb({ totalUsers: 3 });
  const result = await defaultAdmin.run(
    { query },
    {
      env: { DEFAULT_ADMIN_PASSWORD: "senha-de-teste-123" },
      hashPassword: fakeHash,
      ...silent,
    },
  );
  assert.strictEqual(result.created, false);
  assert.ok(!calls.some((c) => /INSERT INTO|UPDATE/i.test(c.sqlText)));
});

test("seed admin: senha curta aborta com mensagem clara", async () => {
  const { query } = fakeDb();
  await assert.rejects(
    defaultAdmin.run(
      { query },
      { env: { DEFAULT_ADMIN_PASSWORD: "curta" }, hashPassword: fakeHash, ...silent },
    ),
    /pelo menos 8 caracteres/,
  );
});

test("retry de conexão: 40613 (banco pausado) é transitório, login inválido não", () => {
  assert.strictEqual(db.isTransientConnectionError({ number: 40613 }), true);
  assert.strictEqual(
    db.isTransientConnectionError({ message: "Database unavailable (40613)" }),
    true,
  );
  assert.strictEqual(db.isTransientConnectionError({ code: "ETIMEOUT" }), true);
  assert.strictEqual(db.isTransientConnectionError({ number: 18456 }), false);
  assert.strictEqual(db.isTransientConnectionError(null), false);
});

test("health check: GET /health registrado fora de /api", () => {
  const indexJs = fs.readFileSync(
    path.join(__dirname, "..", "server", "index.js"),
    "utf8",
  );
  assert.match(indexJs, /app\.get\("\/health"/);
});
