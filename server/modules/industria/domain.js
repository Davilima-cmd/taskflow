/**
 * Regras de domínio da Indústria — funções puras.
 *
 * - Ordem de produção: ABERTA → EM_PRODUCAO → FINALIZADA; CANCELADA a
 *   partir de ABERTA ou EM_PRODUCAO (mesmo estilo da state machine de
 *   compras, mas sem persistência aqui).
 * - Insumos necessários: quantidade do produto × ficha técnica.
 * - Agregação da necessidade: soma por insumo nas ordens em aberto — é a
 *   demanda futura que o planejamento usa (diferente da sugestão de
 *   compra por consumo passado em estoque/domain.js).
 */

const { toNumber, round2 } = require("../estoque/domain");

const STATUS_ORDEM_PRODUCAO = [
  "ABERTA",
  "EM_PRODUCAO",
  "FINALIZADA",
  "CANCELADA",
];

const TRANSICOES_ORDEM_PRODUCAO = {
  ABERTA: ["EM_PRODUCAO", "CANCELADA"],
  EM_PRODUCAO: ["FINALIZADA", "CANCELADA"],
  FINALIZADA: [],
  CANCELADA: [],
};

/** Status que contam como "ordem em aberto" para o planejamento. */
const STATUS_ORDEM_ABERTA = ["ABERTA", "EM_PRODUCAO"];

function statusOrdemValido(status) {
  return STATUS_ORDEM_PRODUCAO.includes(
    String(status || "").trim().toUpperCase(),
  );
}

function podeTransicionarOrdem(statusAtual, novoStatus) {
  const atual = String(statusAtual || "").trim().toUpperCase();
  const novo = String(novoStatus || "").trim().toUpperCase();
  if (!statusOrdemValido(atual) || !statusOrdemValido(novo)) return false;
  return (TRANSICOES_ORDEM_PRODUCAO[atual] || []).includes(novo);
}

function transicoesPermitidasOrdem(statusAtual) {
  const atual = String(statusAtual || "").trim().toUpperCase();
  return TRANSICOES_ORDEM_PRODUCAO[atual] || [];
}

/** Quanto ainda falta produzir na ordem (nunca negativo). */
function quantidadeRestante(ordem = {}) {
  return Math.max(
    0,
    round2(toNumber(ordem.quantidade) - toNumber(ordem.quantidade_finalizada)),
  );
}

/**
 * Insumos necessários para produzir `quantidade` unidades do produto:
 * quantidade × quantidade_por_unidade da ficha técnica.
 */
function calcularInsumosNecessarios(quantidade, insumosFicha = []) {
  const qtd = toNumber(quantidade);
  if (!(qtd > 0)) return [];
  return (Array.isArray(insumosFicha) ? insumosFicha : []).map((insumo) => ({
    insumo_produto_id: Number(insumo.insumo_produto_id),
    quantidade_por_unidade: toNumber(insumo.quantidade_por_unidade),
    quantidade_necessaria: round2(
      qtd * toNumber(insumo.quantidade_por_unidade),
    ),
  }));
}

/**
 * Agrega a necessidade de insumos de várias ordens (cada ordem contribui
 * com seus insumos já calculados): soma por insumo_produto_id.
 */
function agregarNecessidadePorInsumo(ordensComInsumos = []) {
  const porInsumo = new Map();
  for (const ordem of Array.isArray(ordensComInsumos) ? ordensComInsumos : []) {
    for (const insumo of Array.isArray(ordem.insumos) ? ordem.insumos : []) {
      const id = Number(insumo.insumo_produto_id);
      if (!id) continue;
      const atual = porInsumo.get(id) || 0;
      porInsumo.set(id, round2(atual + toNumber(insumo.quantidade_necessaria)));
    }
  }
  return [...porInsumo.entries()].map(([insumo_produto_id, necessidade]) => ({
    insumo_produto_id,
    necessidade,
  }));
}

module.exports = {
  STATUS_ORDEM_PRODUCAO,
  TRANSICOES_ORDEM_PRODUCAO,
  STATUS_ORDEM_ABERTA,
  statusOrdemValido,
  podeTransicionarOrdem,
  transicoesPermitidasOrdem,
  quantidadeRestante,
  calcularInsumosNecessarios,
  agregarNecessidadePorInsumo,
};
