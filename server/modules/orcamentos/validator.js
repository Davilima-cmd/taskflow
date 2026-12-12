// Validador do módulo Orçamentos
function validateCreate(req, res, next) {
  const { cliente, customer_name, itens } = req.body || {};
  if (!cliente && !customer_name) {
    return res.status(400).json({ error: "Cliente é obrigatório." });
  }
  if (!Array.isArray(itens) || !itens.length) {
    return res
      .status(400)
      .json({ error: "O orçamento precisa de ao menos um item." });
  }
  for (const item of itens) {
    const quantidade = Number(item.quantidade ?? item.quantity ?? 0);
    const preco = Number(item.preco_unitario ?? item.price ?? 0);
    if (!Number.isFinite(quantidade) || quantidade <= 0) {
      return res
        .status(400)
        .json({ error: "Cada item precisa de quantidade maior que zero." });
    }
    if (!Number.isFinite(preco) || preco < 0) {
      return res
        .status(400)
        .json({ error: "Cada item precisa de preço maior ou igual a zero." });
    }
  }
  return next();
}

module.exports = { validateCreate };
