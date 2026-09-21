function validateCreate(req, res, next) {
  const { name } = req.body;
  if (!name || !String(name || "").trim()) {
    return res.status(400).json({ error: "Nome do vendedor ? obrigatorio." });
  }
  return next();
}
module.exports = { validateCreate };
