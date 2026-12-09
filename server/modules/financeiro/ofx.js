/**
 * Conciliação bancária — parser OFX e casamento de títulos.
 *
 * Módulo puro (sem banco, sem dependências): o OFX é texto no formato
 * SGML — tags como <TRNTYPE>DEBIT não têm tag de fechamento, o valor vai
 * até o próximo '<' — então o parser extrai os campos por regex em vez
 * de um parser XML. Nada aqui toca no banco; a persistência vive em
 * server/modules/financeiro/conciliacaoRepository.js.
 *
 * Casamento (valor + data e/ou identificador):
 * - direção: título RECEITA casa com linha de entrada (valor > 0);
 *   título DESPESA casa com linha de saída (valor < 0);
 * - "exato": mesmo valor em centavos + mesma data;
 * - "identificador": o memo/nome da linha cita "Pedido #N" (N = id do
 *   pedido de origem do título) + mesmo valor, com até 30 dias de
 *   diferença — é o caso do PIX/boleto cuja compensação cai dias depois;
 * - "provavel": mesmo valor + data com até 3 dias de diferença.
 * Só "exato" e "identificador" baixam sozinhos na importação; "provavel"
 * vira sugestão para o operador confirmar ou rejeitar. Se dois títulos
 * empatarem no melhor nível, a linha fica sem casamento automático
 * (ambígua) e vai para a decisão manual.
 */

function parseOfxDate(raw) {
  const text = String(raw || "").trim();
  const match = text.match(/^(\d{4})(\d{2})(\d{2})/);
  if (!match) return null;
  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  );
  return Number.isNaN(date.getTime()) ? null : date;
}

function parseOfxAmount(raw) {
  const text = String(raw || "").trim();
  if (!text) return null;
  // Formato brasileiro "1.234,56" (ponto de milhar + vírgula decimal).
  if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(text)) {
    const normalized = text.replace(/\./g, "").replace(",", ".");
    const value = Number(normalized);
    return Number.isFinite(value) ? value : null;
  }
  const value = Number(text.replace(",", "."));
  return Number.isFinite(value) ? value : null;
}

/** Valor de <TAG>...</TAG> — em SGML o valor vai até o próximo '<'. */
function fieldOf(block, tag) {
  const match = String(block || "").match(
    new RegExp(`<${tag}>([^<]*)`, "i"),
  );
  return match ? match[1].trim() : null;
}

function parseOfx(texto) {
  const raw = String(texto || "");
  if (!raw.trim()) {
    throw Object.assign(new Error("Arquivo OFX vazio."), { statusCode: 400 });
  }
  if (!/<OFX>/i.test(raw)) {
    throw Object.assign(
      new Error("Arquivo OFX inválido: tag <OFX> não encontrada."),
      { statusCode: 400 },
    );
  }

  const banco = fieldOf(raw, "BANKID");
  const conta = fieldOf(raw, "ACCTID");
  const dataInicio = parseOfxDate(fieldOf(raw, "DTSTART"));
  const dataFim = parseOfxDate(fieldOf(raw, "DTEND"));

  const transacoes = [];
  const blocos = raw.match(/<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi) || [];
  for (const bloco of blocos) {
    const valor = parseOfxAmount(fieldOf(bloco, "TRNAMT"));
    if (valor === null) continue;
    transacoes.push({
      tipo: (fieldOf(bloco, "TRNTYPE") || "").toUpperCase() || null,
      data: parseOfxDate(fieldOf(bloco, "DTPOSTED")),
      valor,
      fitid: fieldOf(bloco, "FITID"),
      nome: fieldOf(bloco, "NAME"),
      memo: fieldOf(bloco, "MEMO"),
      checknum: fieldOf(bloco, "CHECKNUM"),
    });
  }

  return { banco, conta, dataInicio, dataFim, transacoes };
}

function toCents(value) {
  return Math.round(Number(value || 0) * 100);
}

function toDayStart(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function diffDays(a, b) {
  const startA = toDayStart(a);
  const startB = toDayStart(b);
  if (startA === null || startB === null) return null;
  return Math.round(Math.abs(startA - startB) / 86400000);
}

/**
 * Referência de pedido citada no memo/nome da linha ("Pedido #10",
 * "pedido#10", "PEDIDO 10"). Só vale quando o título nasceu de um
 * pedido (reference_type "pedido" ou task_id preenchido).
 */
function pedidoCitadaNaLinha(linha) {
  const text = `${linha.nome || ""} ${linha.memo || ""}`;
  const match = text.match(/pedido\s*#?\s*(\d+)/i);
  return match ? Number(match[1]) : null;
}

function tituloTemPedido(titulo, pedidoId) {
  if (!pedidoId) return false;
  if (
    String(titulo.reference_type || "").toLowerCase() === "pedido" &&
    Number(titulo.reference_id) === pedidoId
  ) {
    return true;
  }
  return Number(titulo.task_id) === pedidoId;
}

function tituloAberto(titulo) {
  const status = String(titulo.status || "").toUpperCase();
  return status !== "CANCELADO" && status !== "PAGO";
}

function direcaoCompativel(linha, titulo) {
  const valor = Number(linha.valor || 0);
  if (valor === 0) return false;
  if (String(titulo.type || "").toUpperCase() === "RECEITA") return valor > 0;
  if (String(titulo.type || "").toUpperCase() === "DESPESA") return valor < 0;
  return false;
}

/**
 * Avalia os candidatos de uma linha, do melhor para o pior nível.
 * Retorna [{ titulo, confianca, motivo }] ordenados por nível e, em
 * empate, por menor diferença de data.
 */
function avaliarCandidatos(linha, titulos) {
  const valorCents = toCents(linha.valor);
  if (valorCents === 0) return [];
  const pedidoId = pedidoCitadaNaLinha(linha);
  const nivel = { exato: 0, identificador: 1, provavel: 2 };

  const candidatos = [];
  for (const titulo of titulos || []) {
    if (!tituloAberto(titulo)) continue;
    if (!direcaoCompativel(linha, titulo)) continue;
    if (toCents(titulo.amount) !== valorCents) continue;

    const dias = diffDays(linha.data, titulo.due_date);
    const temIdentificador = tituloTemPedido(titulo, pedidoId);

    if (dias === 0) {
      candidatos.push({
        titulo,
        confianca: "exato",
        motivo: "Mesmo valor e mesma data.",
      });
    } else if (temIdentificador && (dias === null || dias <= 30)) {
      candidatos.push({
        titulo,
        confianca: "identificador",
        motivo: `Memo cita o pedido #${pedidoId} do título.`,
      });
    } else if (dias !== null && dias >= 1 && dias <= 3) {
      candidatos.push({
        titulo,
        confianca: "provavel",
        motivo: `Mesmo valor, vencimento a ${dias} dia(s) da linha.`,
      });
    }
  }

  candidatos.sort((a, b) => {
    const porNivel = nivel[a.confianca] - nivel[b.confianca];
    if (porNivel !== 0) return porNivel;
    const diasA = diffDays(linha.data, a.titulo.due_date);
    const diasB = diffDays(linha.data, b.titulo.due_date);
    return (diasA === null ? 99 : diasA) - (diasB === null ? 99 : diasB);
  });
  return candidatos;
}

/**
 * Casamento automático: para cada linha, o melhor candidato — só quando
 * é único no melhor nível e o nível é "exato" ou "identificador".
 * Linhas ambíguas (dois títulos empatados) ou só "provavel" ficam fora.
 */
function casarAutomaticamente(linhas, titulos) {
  const casamentos = [];
  for (const linha of linhas || []) {
    const candidatos = avaliarCandidatos(linha, titulos);
    if (!candidatos.length) continue;
    const melhor = candidatos[0];
    if (melhor.confianca === "provavel") continue;
    const empatados = candidatos.filter(
      (c) => c.confianca === melhor.confianca,
    );
    if (empatados.length > 1) continue;
    casamentos.push({
      linhaId: linha.id ?? null,
      tituloId: melhor.titulo.id,
      confianca: melhor.confianca,
      motivo: melhor.motivo,
    });
  }
  return casamentos;
}

/**
 * Sugestões para decisão manual: para cada linha sem casamento
 * automático, os candidatos "provavel" (e os "identificador"/"exato"
 * empatados, que o automático recusou por ambiguidade).
 */
function sugerirCasamentos(linhas, titulos, automaticos = []) {
  const automaticas = new Set(
    (automaticos || []).map((c) => c.linhaId),
  );
  const sugestoes = [];
  for (const linha of linhas || []) {
    if (automaticas.has(linha.id ?? null)) continue;
    const candidatos = avaliarCandidatos(linha, titulos);
    if (!candidatos.length) continue;
    const melhor = candidatos[0];
    sugestoes.push({
      linhaId: linha.id ?? null,
      tituloId: melhor.titulo.id,
      confianca: melhor.confianca,
      motivo: melhor.motivo,
      alternativas: candidatos.slice(1, 4).map((c) => c.titulo.id),
    });
  }
  return sugestoes;
}

module.exports = {
  parseOfx,
  parseOfxDate,
  parseOfxAmount,
  casarAutomaticamente,
  sugerirCasamentos,
  avaliarCandidatos,
};
