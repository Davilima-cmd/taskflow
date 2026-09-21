// ?? Validador do M?dulo Financeiro
function validateCreate(req, res, next) {
  const { amount, description } = req.body;
  if (!description || !String(description || "").trim()) {
    return res.status(400).json({ error: "A descri??o ? obrigatoria." });
  }
  if (amount === undefined || amount === null || parseFloat(amount) <= 0) {
    return res.status(400).json({ error: "O importo deve ser v?lido e maior que zero." });
  }
  return next();
}

module.exports = { validateCreate };
