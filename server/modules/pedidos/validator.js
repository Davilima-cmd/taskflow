// ?? Validador do M?dulo Pedidos
//
// Campos de chocolate (Passo 9): `sabor`, `tipo_casca` e `qtd_casca` sao
// especializacao do produto, nao desvio — e sao OPCIONAIS no pedido. O
// pedido nao deve exigi-los para produtos que nao sao chocolate. A regra
// por tipo de produto (obrigatorio so quando o produto for chocolate)
// depende do campo `tipo` do produto, que e do Passo 4 (ainda em
// andamento): ate la, estes campos so sao validados quando informados —
// nunca exigidos. `cascas` e campo do produto (tabela products), nao do
// pedido, e nao passa por este validador.
function validateCreate(req, res, next) {
  const { title } = req.body;
  if (!title || !String(title || "").trim()) {
    return res.status(400).json({ error: "O t?tulo do pedido ? obrigatorio." });
  }
  const chocolateError = validateChocolateFields(req.body);
  if (chocolateError) {
    return res.status(400).json({ error: chocolateError });
  }
  return next();
}

// Valida os campos de chocolate SOMENTE quando informados: ausentes (ou
// nulos) passam sem erro. `qtd_casca` aceita numero ou string numerica.
function validateChocolateFields(body = {}) {
  if (
    body.sabor !== undefined &&
    body.sabor !== null &&
    typeof body.sabor !== "string"
  ) {
    return "O sabor deve ser um texto.";
  }
  if (
    body.tipo_casca !== undefined &&
    body.tipo_casca !== null &&
    typeof body.tipo_casca !== "string"
  ) {
    return "O tipo de casca deve ser um texto.";
  }
  if (
    body.qtd_casca !== undefined &&
    body.qtd_casca !== null &&
    body.qtd_casca !== ""
  ) {
    const qtd = Number(body.qtd_casca);
    if (!Number.isInteger(qtd) || qtd < 0) {
      return "A quantidade de cascas deve ser um número inteiro maior ou igual a zero.";
    }
  }
  return null;
}

function validateMove(req, res, next) {
  const { column_id } = req.body;
  if (!column_id) {
    return res.status(400).json({ error: "column_id ? obrigatoria." });
  }
  return next();
}

module.exports = { validateCreate, validateMove, validateChocolateFields };
