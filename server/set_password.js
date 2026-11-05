// Script de manutenção: define/reseta a senha de um usuário via linha de comando.
// Uso: node set_password.js <email> <nova_senha>
const bcrypt = require('bcrypt');
const { query } = require('./db');

const [, , email, newPassword] = process.argv;

async function setPassword() {
  if (!email || !newPassword) {
    console.error('Uso: node set_password.js <email> <nova_senha>');
    process.exit(1);
  }

  const hash = await bcrypt.hash(newPassword, 10);
  const result = await query(
    "UPDATE users SET password_hash = $1 WHERE email = $2 RETURNING id",
    [hash, email],
  );
  if (!result.rows.length) {
    console.error(`Nenhum usuário encontrado com o e-mail ${email}.`);
    process.exit(1);
  }
  console.log(`Senha atualizada para ${email}.`);
  process.exit(0);
}
setPassword();
