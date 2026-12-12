// Validador do módulo Indústria
function validateFicha(req, res, next) {
  const { produto_id, product_id, insumos } = req.body || {};
  if (!produto_id && !product_id) {
    return res.status(400).json({ error: "produto_id é obrigatório." });
  }
  if (insumos !== undefined && !Array.isArray(insumos)) {
    return res.status(400).json({ error: "insumos deve ser uma lista." });
  }
  if (Array.isArray(insumos)) {
    for (const insumo of insumos) {
      const insumoId = Number(
        insumo.insumo_produto_id ?? insumo.produto_id ?? 0,
      );
      const quantidade = Number(
        insumo.quantidade_por_unidade ?? insumo.quantidade ?? 0,
      );
      if (!insumoId) {
        return res
          .status(400)
          .json({ error: "Cada insumo precisa de insumo_produto_id." });
      }
      if (!Number.isFinite(quantidade) || quantidade <= 0) {
        return res.status(400).json({
          error:
            "Cada insumo precisa de quantidade_por_unidade maior que zero.",
        });
      }
    }
  }
  return next();
}

function validateOrdem(req, res, next) {
  const { produto_id, product_id, quantidade } = req.body || {};
  if (!produto_id && !product_id) {
    return res.status(400).json({ error: "produto_id é obrigatório." });
  }
  const qtd = Number(quantidade ?? 0);
  if (!Number.isFinite(qtd) || qtd <= 0) {
    return res
      .status(400)
      .json({ error: "A ordem precisa de quantidade maior que zero." });
  }
  return next();
}

function validateApontamento(req, res, next) {
  const { quantidade_finalizada, quantidade } = req.body || {};
  const qtd = Number(quantidade_finalizada ?? quantidade ?? 0);
  if (!Number.isFinite(qtd) || qtd <= 0) {
    return res.status(400).json({
      error: "O apontamento precisa de quantidade_finalizada maior que zero.",
    });
  }
  return next();
}

module.exports = { validateFicha, validateOrdem, validateApontamento };
