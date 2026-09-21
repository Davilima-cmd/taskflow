function validateCreate(req, res, next) {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: "Nome, e-mail e senha s?o obrigatorios." });
  }
  return next();
}

function validatePassword(req, res, next) {
  const { current_password, new_password } = req.body;
  if (!current_password || !new_password) {
    return res.status(400).json({ error: "Senha atual e nova s?o obrigatorias." });
  }
  if (String(new_password).length < 6) {
    return res.status(400).json({ error: "A nova senha deve ter ao menos 6 caracteres." });
  }
  return next();
}
module.exports = { validateCreate, validatePassword };
