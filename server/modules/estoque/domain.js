/**
 * Regras de domínio de estoque — FONTE ÚNICA DA VERDADE.
 *
 * Regra central do ERP:
 *   ESTOQUE DISPONÍVEL = ESTOQUE FÍSICO - ESTOQUE RESERVADO
 *
 * Essa conta existe APENAS aqui (`computeAvailable`) e é usada por leitura,
 * escrita de saldo, notificações, sugestão de compra e IA. Nenhuma tela ou
 * módulo deve recalcular disponibilidade por conta própria.
 */

const TIPOS_MOVIMENTO = {
  entrada: {
    label: "Entrada",
    afeta: "fisico",
    absoluto: false,
    sinal: 1,
  },
  devolucao: {
    label: "Devolução",
    afeta: "fisico",
    absoluto: false,
    sinal: 1,
  },
  saida: {
    label: "Saída",
    afeta: "fisico",
    absoluto: false,
    sinal: -1,
  },
  ajuste: {
    label: "Ajuste",
    afeta: "fisico",
    absoluto: false,
    sinal: 1,
    numericoAssinado: true,
  },
  inventario: {
    label: "Inventário",
    afeta: "fisico",
    absoluto: true,
    sinal: 1,
  },
  reserva: {
    label: "Reserva",
    afeta: "reservado",
    absoluto: false,
    sinal: 1,
  },
  cancelamento: {
    label: "Cancelamento de reserva",
    afeta: "reservado",
    absoluto: false,
    sinal: -1,
  },
  transferencia: {
    label: "Transferência entre depósitos",
    afeta: "nenhum",
    absoluto: false,
    sinal: 0,
  },
};

const TIPOS_VALIDOS = Object.keys(TIPOS_MOVIMENTO);

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function round2(value) {
  return Math.round((toNumber(value) + Number.EPSILON) * 100) / 100;
}

/** ESTOQUE DISPONÍVEL = FÍSICO - RESERVADO (única implementação no sistema). */
function computeAvailable(quantity, reservedQuantity) {
  return round2(toNumber(quantity) - toNumber(reservedQuantity));
}

function isBelowMinimum(available, minimum) {
  const min = toNumber(minimum);
  if (min <= 0) return false;
  return toNumber(available) < min;
}

function domainError(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

/**
 * Calcula o próximo estado do saldo para um movimento.
 * @returns {{quantity:number, reserved_quantity:number, available_quantity:number}}
 */
function applyMovement({
  tipo,
  quantidade,
  quantity = 0,
  reserved_quantity = 0,
  movimentos = TIPOS_MOVIMENTO,
} = {}) {
  const normalizedTipo = String(tipo || "").trim().toLowerCase();
  const rule = movimentos[normalizedTipo];

  if (!rule) {
    throw domainError(
      `Tipo de movimento inválido: '${tipo}'. Tipos aceitos: ${Object.keys(movimentos).join(", ")}.`,
    );
  }

  const qtd = toNumber(quantidade, NaN);
  if (!Number.isFinite(qtd) || qtd === 0) {
    throw domainError("Quantidade do movimento deve ser diferente de zero.");
  }
  if (qtd < 0 && !rule.numericoAssinado) {
    // Só o ajuste aceita valor negativo (delta assinado).
    throw domainError(
      `Quantidade negativa não é aceita em '${normalizedTipo}'. Use o tipo de movimento correto (ex.: 'saida').`,
    );
  }

  const currentPhysical = toNumber(quantity);
  const currentReserved = toNumber(reserved_quantity);

  let nextPhysical = currentPhysical;
  let nextReserved = currentReserved;

  if (rule.afeta === "fisico") {
    nextPhysical = rule.absoluto
      ? qtd
      : currentPhysical + qtd * rule.sinal;
  } else if (rule.afeta === "reservado") {
    nextReserved = currentReserved + qtd * rule.sinal;
  }

  if (nextPhysical < 0) {
    throw domainError(
      `Movimento bloqueado: o estoque físico ficaria negativo (${round2(nextPhysical)}). Ajuste a quantidade ou lance a entrada correspondente.`,
    );
  }
  if (nextReserved < 0) {
    throw domainError(
      `Movimento bloqueado: o estoque reservado ficaria negativo (${round2(nextReserved)}).`,
    );
  }
  if (nextReserved > nextPhysical) {
    throw domainError(
      `Movimento bloqueado: reserva (${round2(nextReserved)}) maior que o estoque físico (${round2(nextPhysical)}).`,
    );
  }

  return {
    quantity: round2(nextPhysical),
    reserved_quantity: round2(nextReserved),
    available_quantity: computeAvailable(nextPhysical, nextReserved),
  };
}

/**
 * Movimentos de ajuste/inventário mudam o saldo de forma sensível: exigem
 * aprovação de perfil ADMIN+ (motor de aprovação, regra `ajuste_estoque`).
 */
function requiresApproval(tipo) {
  const normalized = String(tipo || "").trim().toLowerCase();
  return normalized === "ajuste" || normalized === "inventario";
}

/**
 * Sugestão de compra (configurável) a partir de dados reais:
 * saldo disponível, estoque mínimo e consumo médio do período.
 *
 * Regra (documentada e explícita — pode ser ajustada por parâmetro):
 *   consumo_medio_diario = consumo_periodo / janela_dias
 *   necessidade          = max(0, minimo - disponivel) + consumo_medio_diario * prazo_reposicao_dias
 */
function buildPurchaseSuggestion(items = [], options = {}) {
  const janelaDias = Math.max(1, Number(options.janela_dias || options.dias || 30));
  const prazoReposicaoDias = Math.max(
    1,
    Number(options.prazo_reposicao_dias || 15),
  );

  return (Array.isArray(items) ? items : [])
    .map((item) => {
      const disponivel = toNumber(item.disponivel);
      const minimo = toNumber(item.estoque_minimo);
      const consumoPeriodo = toNumber(item.consumo_periodo);
      const consumoMedioDiario = round2(consumoPeriodo / janelaDias);
      const coberturaDias =
        consumoMedioDiario > 0 ? round2(disponivel / consumoMedioDiario) : null;
      const deficit = Math.max(0, round2(minimo - disponivel));
      const reposicao = round2(consumoMedioDiario * prazoReposicaoDias);
      const quantidadeSugerida = round2(deficit + reposicao);

      return {
        produto_id: item.id,
        nome: item.name,
        disponivel,
        estoque_minimo: minimo,
        consumo_periodo: consumoPeriodo,
        consumo_medio_diario: consumoMedioDiario,
        cobertura_dias: coberturaDias,
        deficit_minimo: deficit,
        quantidade_sugerida: quantidadeSugerida,
        custo_unitario: toNumber(item.preco_custo),
        custo_estimado: round2(quantidadeSugerida * toNumber(item.preco_custo)),
        prioridade:
          disponivel <= 0 ? "critica" : disponivel < minimo ? "alta" : "normal",
      };
    })
    .filter((item) => item.quantidade_sugerida > 0)
    .sort((a, b) => b.custo_estimado - a.custo_estimado || a.nome.localeCompare(b.nome));
}

module.exports = {
  TIPOS_MOVIMENTO,
  TIPOS_VALIDOS,
  computeAvailable,
  isBelowMinimum,
  applyMovement,
  requiresApproval,
  buildPurchaseSuggestion,
  round2,
  toNumber,
  domainError,
};

