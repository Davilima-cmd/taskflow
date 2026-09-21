function validateCreateProduct(req, res, next) {
  const { name, price } = req.body;
  if (!name || !String(name || "").trim()) {
    return res.status(400).json({ error: "Nome do produto ? obrigatorio." });
  }
  if (price === undefined || price === null || parseFloat(price) < 0) {
    return res.status(400).json({ error: "Pre?o inv?lido." });
  }
  return next();
}

module.exports = { validateCreateProduct };
