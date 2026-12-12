/**
 * Reprocessamento de estoque — Passo 4 do plano (completar o Estoque).
 *
 * Recalcula `saldos_estoque` a partir de `movimentos_estoque`, sem
 * nenhuma rotina prévia de recálculo no projeto (os saldos eram
 * mantidos só incrementalmente por cada movimento).
 *
 * Tudo aqui é puro (sem banco): o repositório lê os movimentos e
 * aplica o resultado; os testes exercitam estas funções sem SQL.
 *
 * Regra do replay: os movimentos são refeitos em ordem cronológica
 * (id ASC) com as MESMAS travas de `domain.applyMovement`, partindo
 * do zero. Por isso o resultado é o saldo que o sistema deveria ter.
 *
 * Caso especial — transferência: o repositório grava DOIS lançamentos
 * com tipo 'transferencia' (origem com quantidade negativa e
 * armazem_destino_id preenchido; destino com quantidade positiva e
 * sem destino). O domínio trata 'transferencia' como efeito nulo, então
 * o replay mapeia cada linha para o seu efeito real:
 *   origem  (com armazem_destino_id) → 'saida' de |quantidade|
 *   destino (sem armazem_destino_id) → 'entrada' de |quantidade|
 */

const { applyMovement, computeAvailable } = require("./domain");

function chaveSaldo(productId, armazemId) {
  return `${Number(productId)}:${Number(armazemId)}`;
}

function round2(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Mapeia a linha bruta do movimento para o efeito que o domínio entende. */
function efeitoMovimento(movimento) {
  const tipo = String(movimento.tipo || "").trim().toLowerCase();
  const quantidade = Number(movimento.quantidade);
  if (tipo === "transferencia") {
    if (movimento.armazem_destino_id) {
      return { tipo: "saida", quantidade: Math.abs(quantidade) };
    }
    return { tipo: "entrada", quantidade: Math.abs(quantidade) };
  }
  return { tipo, quantidade };
}

/**
 * Refaz os saldos a partir dos movimentos (ordem de entrada = ordem
 * cronológica; o chamador ordena por id ASC).
 *
 * @returns {{ saldos: Array, ignorados: number }}
 *   saldos: [{ product_id, armazem_id, quantity, reserved_quantity,
 *               available_quantity }] — só as chaves que tiveram
 *           movimento válido.
 *   ignorados: linhas sem produto/depósito ou com quantidade zero
 *           (não alteram saldo e seriam rejeitadas pelo domínio).
 * @throws erro do domínio com o id do movimento, quando o replay
 *   encontra um histórico inconsistente (ex.: reserva maior que o
 *   físico) — falhar alto é melhor que corrigir o saldo errado.
 */
function recomputeSaldos(movimentos = []) {
  const saldos = new Map();
  let ignorados = 0;

  for (const movimento of Array.isArray(movimentos) ? movimentos : []) {
    const produtoId = Number(
      movimento.product_id ?? movimento.produto_id ?? 0,
    );
    const armazemId = Number(movimento.armazem_id ?? 0);
    if (!produtoId || !armazemId) {
      ignorados += 1;
      continue;
    }

    const { tipo, quantidade } = efeitoMovimento(movimento);
    if (!Number.isFinite(quantidade) || quantidade === 0) {
      ignorados += 1;
      continue;
    }

    const key = chaveSaldo(produtoId, armazemId);
    const atual = saldos.get(key) || {
      product_id: produtoId,
      armazem_id: armazemId,
      quantity: 0,
      reserved_quantity: 0,
    };

    let proximo;
    try {
      proximo = applyMovement({
        tipo,
        quantidade,
        quantity: atual.quantity,
        reserved_quantity: atual.reserved_quantity,
      });
    } catch (err) {
      const id = movimento.id !== undefined ? ` #${movimento.id}` : "";
      throw Object.assign(
        new Error(
          `Reprocessamento interrompido no movimento${id} ` +
            `(produto ${produtoId}, depósito ${armazemId}, tipo '${tipo}', ` +
            `quantidade ${quantidade}): ${err.message}`,
        ),
        { statusCode: 400 },
      );
    }

    saldos.set(key, {
      product_id: produtoId,
      armazem_id: armazemId,
      quantity: proximo.quantity,
      reserved_quantity: proximo.reserved_quantity,
      available_quantity: proximo.available_quantity,
    });
  }

  return { saldos: [...saldos.values()], ignorados };
}

/**
 * Compara saldos recalculados com os saldos atuais.
 * Saldos atuais sem nenhum movimento entram como "vai para zero".
 *
 * @returns Array<{ product_id, armazem_id, antes, depois, divergente }>
 */
function diffSaldos(calculados = [], atuais = []) {
  const mapaAtual = new Map(
    (Array.isArray(atuais) ? atuais : []).map((saldo) => [
      chaveSaldo(saldo.product_id, saldo.armazem_id),
      saldo,
    ]),
  );
  const vistos = new Set();
  const resultado = [];

  for (const calc of Array.isArray(calculados) ? calculados : []) {
    const key = chaveSaldo(calc.product_id, calc.armazem_id);
    vistos.add(key);
    const atual = mapaAtual.get(key);
    const antes = {
      quantity: round2(atual ? atual.quantity : 0),
      reserved_quantity: round2(atual ? atual.reserved_quantity : 0),
      available_quantity: round2(
        computeAvailable(
          atual ? atual.quantity : 0,
          atual ? atual.reserved_quantity : 0,
        ),
      ),
    };
    const depois = {
      quantity: round2(calc.quantity),
      reserved_quantity: round2(calc.reserved_quantity),
      available_quantity: round2(calc.available_quantity),
    };
    resultado.push({
      product_id: Number(calc.product_id),
      armazem_id: Number(calc.armazem_id),
      antes,
      depois,
      divergente:
        antes.quantity !== depois.quantity ||
        antes.reserved_quantity !== depois.reserved_quantity,
    });
  }

  for (const atual of Array.isArray(atuais) ? atuais : []) {
    const key = chaveSaldo(atual.product_id, atual.armazem_id);
    if (vistos.has(key)) continue;
    const antes = {
      quantity: round2(atual.quantity),
      reserved_quantity: round2(atual.reserved_quantity),
      available_quantity: round2(
        computeAvailable(atual.quantity, atual.reserved_quantity),
      ),
    };
    const depois = { quantity: 0, reserved_quantity: 0, available_quantity: 0 };
    resultado.push({
      product_id: Number(atual.product_id),
      armazem_id: Number(atual.armazem_id),
      antes,
      depois,
      divergente:
        antes.quantity !== 0 || antes.reserved_quantity !== 0,
    });
  }

  return resultado;
}

/** Chave da trava de concorrência (em memória + sp_getapplock). */
function buildReprocessamentoLockKey(companyId, produtoId, armazemId) {
  return [
    "reprocessar_estoque",
    Number(companyId) || "sem_empresa",
    produtoId ? Number(produtoId) : "todos",
    armazemId ? Number(armazemId) : "todos",
  ].join(":");
}

/**
 * Dois escopos de reprocessamento conflitam quando são da mesma empresa
 * e se sobrepõem em produto e em depósito ("todos" sobrepõe tudo).
 * Usado pela trava em memória do service (a trava de banco usa a mesma
 * chave, via sp_getapplock, para instâncias diferentes).
 */
function escoposReprocessamentoConflitam(a, b) {
  if (Number(a.companyId) !== Number(b.companyId)) return false;
  const produtoOk =
    !a.produtoId || !b.produtoId || Number(a.produtoId) === Number(b.produtoId);
  const armazemOk =
    !a.armazemId || !b.armazemId || Number(a.armazemId) === Number(b.armazemId);
  return produtoOk && armazemOk;
}

module.exports = {
  recomputeSaldos,
  diffSaldos,
  efeitoMovimento,
  buildReprocessamentoLockKey,
  escoposReprocessamentoConflitam,
  chaveSaldo,
};
