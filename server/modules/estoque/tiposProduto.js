/**
 * Tipos de produto — Passo 4 do plano (completar o Estoque).
 *
 * A ideia original exige o tipo no cadastro (produto produzido,
 * matéria-prima, insumo, etc.). Vive aqui — e não em
 * `server/modules/estoque/domain.js` — porque o domain.js é a fonte
 * única da verdade dos MOVIMENTOS de estoque e não deve crescer com
 * regras de cadastro (o Passo 3 é o dono dele).
 *
 * A mesma lista vive na migration 007 (CHECK CK_products_tipo) e no
 * frontend (ProductsModal.jsx). Ao mudar aqui, mudar nos três lugares.
 */

const TIPOS_PRODUTO = [
  "produzido",
  "materia_prima",
  "insumo",
  "mercadoria",
  "outro",
];

const TIPOS_PRODUTO_LABELS = {
  produzido: "Produto produzido",
  materia_prima: "Matéria-prima",
  insumo: "Insumo",
  mercadoria: "Mercadoria (revenda)",
  outro: "Outro",
};

const TIPO_PRODUTO_PADRAO = "produzido";

/** Aliases aceitos na entrada (ex.: "Matéria-prima" → "materia_prima"). */
const TIPO_PRODUTO_ALIASES = {
  materia: "materia_prima",
  mp: "materia_prima",
  "materia-prima": "materia_prima",
  produto: "produzido",
  acabado: "produzido",
  revenda: "mercadoria",
};

function tipoProdutoError(value) {
  return Object.assign(
    new Error(
      `Tipo de produto inválido: '${value}'. Tipos aceitos: ${TIPOS_PRODUTO.join(", ")}.`,
    ),
    { statusCode: 400 },
  );
}

/**
 * Normaliza o tipo de produto.
 * - Ausente/ vazio → o padrão ('produzido').
 * - Com acento, espaço, hífen ou maiúsculas → forma canônica.
 * - Valor desconhecido → erro 400 (não inventa tipo silenciosamente).
 */
function normalizeTipoProduto(value, options = {}) {
  const padrao = options.padrao || TIPO_PRODUTO_PADRAO;
  const raw = String(value || "").trim();
  if (!raw) return padrao;

  const semAcento = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  const canonico = semAcento.replace(/[\s-]+/g, "_");

  if (TIPOS_PRODUTO.includes(canonico)) return canonico;
  if (TIPO_PRODUTO_ALIASES[canonico]) return TIPO_PRODUTO_ALIASES[canonico];
  if (TIPO_PRODUTO_ALIASES[semAcento]) return TIPO_PRODUTO_ALIASES[semAcento];

  throw tipoProdutoError(value);
}

module.exports = {
  TIPOS_PRODUTO,
  TIPOS_PRODUTO_LABELS,
  TIPO_PRODUTO_PADRAO,
  normalizeTipoProduto,
};
