// Validador do módulo Documentos de Saída
function validateCreate(req, res, next) {
  const { pedido_id, order_id, itens } = req.body || {};
  if (!pedido_id && !order_id) {
    return res.status(400).json({ error: "pedido_id é obrigatório." });
  }
  if (itens !== undefined && !Array.isArray(itens)) {
    return res.status(400).json({ error: "itens deve ser uma lista." });
  }
  if (Array.isArray(itens)) {
    for (const item of itens) {
      const quantidade = Number(item.quantidade ?? item.quantity ?? 0);
      if (!Number.isFinite(quantidade) || quantidade <= 0) {
        return res
          .status(400)
          .json({ error: "Cada item da saída precisa de quantidade maior que zero." });
      }
    }
  }
  return next();
}

module.exports = { validateCreate };
