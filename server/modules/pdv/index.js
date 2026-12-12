// ============================================================================
// OPERACAO DE LOJA - PDV de balcao (Passo 9 do plano de realinhamento).
//
// Modulo ISOLADO: venda presencial de balcao. Nao faz parte da ideia
// original do sistema (controle de producao + entrega + autoatendimento) e
// nenhum outro modulo importa este modulo - so server/index.js o monta em
// /api/pdv. O PDV depende de pedidos (cria o pedido da venda) e de
// financeiro (baixa do recebimento), mas o nucleo nao depende dele.
//
// Decisao PENDENTE para o Davi: manter isolado como operacao de loja ou
// remover. Ver docs/operacao-de-loja.md. Nao remover nada sem essa decisao.
// ============================================================================

module.exports = require("./routes");
