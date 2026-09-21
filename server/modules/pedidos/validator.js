// ?? Validador do M?dulo Pedidos
function validateCreate(req, res, next) {
  const { title } = req.body;
  if (!title || !String(title || "").trim()) {
    return res.status(400).json({ error: "O t?tulo do pedido ? obrigatorio." });
  }
  return next();
}

function validateMove(req, res, next) {
  const { column_id } = req.body;
  if (!column_id) {
    return res.status(400).json({ error: "column_id ? obrigatoria." });
  }
  return next();
}

module.exports = { validateCreate, validateMove };
