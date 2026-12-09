// Validador do módulo OMS
function bad(res, message) {
  return res.status(400).json({ error: message });
}

function validateZona(req, res, next) {
  const { nome } = req.body || {};
  if (!nome || !String(nome).trim()) {
    return bad(res, "A zona precisa de nome.");
  }
  return next();
}

function validateArea(req, res, next) {
  const { nome, zona_id } = req.body || {};
  if (!nome || !String(nome).trim()) {
    return bad(res, "A área precisa de nome.");
  }
  if (!zona_id) return bad(res, "zona_id é obrigatório.");
  return next();
}

function validatePonto(req, res, next) {
  const { nome } = req.body || {};
  if (!nome || !String(nome).trim()) {
    return bad(res, "O ponto precisa de nome.");
  }
  return next();
}

function validateVeiculo(req, res, next) {
  const { placa } = req.body || {};
  if (!placa || !String(placa).trim()) {
    return bad(res, "O veículo precisa de placa.");
  }
  return next();
}

function validateMotorista(req, res, next) {
  const { nome } = req.body || {};
  if (!nome || !String(nome).trim()) {
    return bad(res, "O motorista precisa de nome.");
  }
  return next();
}

function validateRota(req, res, next) {
  const { data_rota, pedidos, montar_da_agenda } = req.body || {};
  if (!data_rota || !/^\d{4}-\d{2}-\d{2}$/.test(String(data_rota))) {
    return bad(res, "data_rota é obrigatória (AAAA-MM-DD).");
  }
  if (Array.isArray(pedidos)) {
    for (const pedido of pedidos) {
      if (!pedido || !Number(pedido.pedido_id || 0)) {
        return bad(res, "Cada pedido da rota precisa de pedido_id.");
      }
    }
  } else if (!montar_da_agenda) {
    return bad(
      res,
      "A rota precisa de pedidos ou de montar_da_agenda=true.",
    );
  }
  return next();
}

function validateEntrega(req, res, next) {
  const { status, status_entrega } = req.body || {};
  if (!status && !status_entrega) {
    return bad(res, "status é obrigatório.");
  }
  return next();
}

function validateSeparacaoItens(req, res, next) {
  const { itens } = req.body || {};
  if (itens !== undefined && !Array.isArray(itens)) {
    return bad(res, "itens deve ser uma lista.");
  }
  return next();
}

module.exports = {
  validateZona,
  validateArea,
  validatePonto,
  validateVeiculo,
  validateMotorista,
  validateRota,
  validateEntrega,
  validateSeparacaoItens,
};
