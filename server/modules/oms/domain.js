/**
 * Regras de domínio do OMS — funções puras.
 *
 * - Expedição (por parada da rota): AGENDADO → SEPARADO → CARREGADO →
 *   EM_ROTA → ENTREGUE; CANCELADO a partir de AGENDADO, SEPARADO,
 *   CARREGADO ou EM_ROTA (o cancelamento em rota exige observacao — ver
 *   service.js). Mesmo estilo da state machine de compras e da ordem de
 *   produção (Indústria), mas sem persistência aqui.
 * - Rota: PLANEJADA → EM_ANDAMENTO → CONCLUIDA; CANCELADA a partir de
 *   PLANEJADA ou EM_ANDAMENTO.
 * - Ordem de separação (carga): ABERTA → EM_SEPARACAO → SEPARADA;
 *   CANCELADA a partir de ABERTA ou EM_SEPARACAO.
 * - Fila da cozinha: ordena por prioridade (alta primeiro), depois por
 *   prazo de entrega (mais próximo primeiro; sem prazo vai para o fim) e
 *   por id. Sem valores e sem status de pagamento — a cozinha só vê
 *   produção (ver service.filaCozinha).
 * - Montagem da rota: mesma ordem da fila (prazo, prioridade, id) e
 *   atribui a posição sequencial da parada.
 * - Mapa: embed do OpenStreetMap (iframe, sem chave) e links de rota do
 *   Google Maps (sem credencial). Nenhuma biblioteca de mapas via npm —
 *   decisão registrada no Passo 7: sem chave de API, sem custo, e o
 *   navegador do motorista faz a navegação.
 */

const STATUS_ENTREGA = [
  "AGENDADO",
  "SEPARADO",
  "CARREGADO",
  "EM_ROTA",
  "ENTREGUE",
  "CANCELADO",
];

const TRANSICOES_ENTREGA = {
  AGENDADO: ["SEPARADO", "CANCELADO"],
  SEPARADO: ["CARREGADO", "CANCELADO"],
  CARREGADO: ["EM_ROTA", "CANCELADO"],
  EM_ROTA: ["ENTREGUE", "CANCELADO"],
  ENTREGUE: [],
  CANCELADO: [],
};

const STATUS_ROTA = ["PLANEJADA", "EM_ANDAMENTO", "CONCLUIDA", "CANCELADA"];

const TRANSICOES_ROTA = {
  PLANEJADA: ["EM_ANDAMENTO", "CANCELADA"],
  EM_ANDAMENTO: ["CONCLUIDA", "CANCELADA"],
  CONCLUIDA: [],
  CANCELADA: [],
};

const STATUS_SEPARACAO = ["ABERTA", "EM_SEPARACAO", "SEPARADA", "CANCELADA"];

const TRANSICOES_SEPARACAO = {
  ABERTA: ["EM_SEPARACAO", "CANCELADA"],
  EM_SEPARACAO: ["SEPARADA", "CANCELADA"],
  SEPARADA: [],
  CANCELADA: [],
};

/** Status de parada que contam como "entrega encerrada" na rota. */
const STATUS_PARADA_ENCERRADA = ["ENTREGUE", "CANCELADO"];

/** Status de rota que contam como "rota ativa" (o pedido não entra em outra). */
const STATUS_ROTA_ATIVA = ["PLANEJADA", "EM_ANDAMENTO"];

/** Peso da prioridade: quanto menor, mais urgente. */
const PESO_PRIORIDADE = {
  high: 0,
  alta: 0,
  urgent: 0,
  urgente: 0,
  normal: 1,
  low: 2,
  baixa: 2,
};

function normalizarStatus(status) {
  return String(status || "").trim().toUpperCase();
}

function statusEntregaValido(status) {
  return STATUS_ENTREGA.includes(normalizarStatus(status));
}

function podeTransicionarEntrega(statusAtual, novoStatus) {
  const atual = normalizarStatus(statusAtual);
  const novo = normalizarStatus(novoStatus);
  if (!statusEntregaValido(atual) || !statusEntregaValido(novo)) return false;
  return (TRANSICOES_ENTREGA[atual] || []).includes(novo);
}

function transicoesPermitidasEntrega(statusAtual) {
  return TRANSICOES_ENTREGA[normalizarStatus(statusAtual)] || [];
}

function statusRotaValido(status) {
  return STATUS_ROTA.includes(normalizarStatus(status));
}

function podeTransicionarRota(statusAtual, novoStatus) {
  const atual = normalizarStatus(statusAtual);
  const novo = normalizarStatus(novoStatus);
  if (!statusRotaValido(atual) || !statusRotaValido(novo)) return false;
  return (TRANSICOES_ROTA[atual] || []).includes(novo);
}

function statusSeparacaoValido(status) {
  return STATUS_SEPARACAO.includes(normalizarStatus(status));
}

function podeTransicionarSeparacao(statusAtual, novoStatus) {
  const atual = normalizarStatus(statusAtual);
  const novo = normalizarStatus(novoStatus);
  if (!statusSeparacaoValido(atual) || !statusSeparacaoValido(novo)) return false;
  return (TRANSICOES_SEPARACAO[atual] || []).includes(novo);
}

function pesoPrioridade(priority) {
  const chave = String(priority || "normal").trim().toLowerCase();
  return PESO_PRIORIDADE[chave] !== undefined ? PESO_PRIORIDADE[chave] : 1;
}

/** Data de entrega como número (para ordenar); sem prazo vai para o fim. */
function tempoPrazo(dueDate) {
  if (!dueDate) return Number.POSITIVE_INFINITY;
  const tempo = new Date(dueDate).getTime();
  return Number.isFinite(tempo) ? tempo : Number.POSITIVE_INFINITY;
}

/**
 * O pedido está atrasado quando o prazo de entrega é um dia anterior a
 * hoje (comparação por dia, não por hora — due_date é VARCHAR no schema).
 */
function estaAtrasado(dueDate, agora = new Date()) {
  const prazo = tempoPrazo(dueDate);
  if (!Number.isFinite(prazo)) return false;
  const hoje = new Date(agora);
  hoje.setHours(0, 0, 0, 0);
  const diaPrazo = new Date(prazo);
  diaPrazo.setHours(0, 0, 0, 0);
  return diaPrazo.getTime() < hoje.getTime();
}

/**
 * Fila da cozinha: o que fazer primeiro.
 * Ordem: prioridade (alta primeiro) → prazo de entrega (mais próximo
 * primeiro; sem prazo por último) → id (desempate estável).
 */
function ordenarFilaCozinha(pedidos = []) {
  return [...(Array.isArray(pedidos) ? pedidos : [])].sort((a, b) => {
    const porPrioridade = pesoPrioridade(a.priority) - pesoPrioridade(b.priority);
    if (porPrioridade !== 0) return porPrioridade;
    const porPrazo = tempoPrazo(a.due_date) - tempoPrazo(b.due_date);
    if (porPrazo !== 0) return porPrazo;
    return Number(a.id || 0) - Number(b.id || 0);
  });
}

/**
 * Filtro da fila da cozinha: por prioridade, por texto (título/cliente) e
 * só os prontos para entrega (com doc. saída emitido).
 */
function filtrarFilaCozinha(pedidos = [], filtros = {}) {
  const lista = Array.isArray(pedidos) ? pedidos : [];
  const prioridade = String(filtros.prioridade || "").trim().toLowerCase();
  const busca = String(filtros.busca || "").trim().toLowerCase();
  const somenteProntos = filtros.somente_prontos === true || filtros.somente_prontos === "1";
  return lista.filter((pedido) => {
    if (prioridade && String(pedido.priority || "normal").trim().toLowerCase() !== prioridade) {
      return false;
    }
    if (somenteProntos && !pedido.pronto_para_entrega) return false;
    if (busca) {
      const texto = `${pedido.title || ""} ${pedido.cliente || ""} ${pedido.customer_name || ""}`.toLowerCase();
      if (!texto.includes(busca)) return false;
    }
    return true;
  });
}

/**
 * Monta a rota: ordena as paradas (prazo, prioridade, id) e atribui a
 * posição sequencial (1..n). Não altera a lista original.
 */
function montarRota(paradas = []) {
  const ordenadas = [...(Array.isArray(paradas) ? paradas : [])].sort((a, b) => {
    const porPrazo = tempoPrazo(a.data_entrega_prevista || a.due_date) - tempoPrazo(b.data_entrega_prevista || b.due_date);
    if (porPrazo !== 0) return porPrazo;
    const porPrioridade = pesoPrioridade(a.priority) - pesoPrioridade(b.priority);
    if (porPrioridade !== 0) return porPrioridade;
    return Number(a.pedido_id || a.id || 0) - Number(b.pedido_id || b.id || 0);
  });
  return ordenadas.map((parada, indice) => ({
    ...parada,
    posicao: indice + 1,
  }));
}

/**
 * Anexa a parada ativa mais recente (maior id) a cada pedido pronto da
 * agenda. Paradas de rotas canceladas não contam (o repositório já as
 * exclui); sem parada, o pedido está AGENDADO (aguardando rota).
 */
function anexarParadasAosProntos(prontos = [], paradas = []) {
  const porDocumento = new Map();
  for (const parada of Array.isArray(paradas) ? paradas : []) {
    const chave = Number(parada.documento_saida_id);
    if (!chave) continue;
    const atual = porDocumento.get(chave);
    if (!atual || Number(parada.id) > Number(atual.id)) {
      porDocumento.set(chave, parada);
    }
  }
  return (Array.isArray(prontos) ? prontos : []).map((pronto) => {
    const parada = porDocumento.get(Number(pronto.documento_saida_id)) || null;
    return {
      ...pronto,
      status_entrega: parada ? normalizarStatus(parada.status_entrega) : "AGENDADO",
      rota_id: parada ? Number(parada.rota_id) : null,
      parada_id: parada ? Number(parada.id) : null,
      posicao: parada ? Number(parada.posicao) : null,
    };
  });
}

/** A rota está concluída quando nenhuma parada está em aberto. */
function rotaConcluida(paradas = []) {
  const lista = Array.isArray(paradas) ? paradas : [];
  if (!lista.length) return false;
  return lista.every((p) => STATUS_PARADA_ENCERRADA.includes(normalizarStatus(p.status_entrega)));
}

/** A rota saiu do planejamento quando alguma parada deixou AGENDADO. */
function rotaEmAndamento(paradas = []) {
  return (Array.isArray(paradas) ? paradas : []).some(
    (p) => normalizarStatus(p.status_entrega) !== "AGENDADO",
  );
}

// ---------------------------------------------------------------------------
// Mapa — OpenStreetMap (embed, sem chave) + Google Maps (links, sem chave)
// ---------------------------------------------------------------------------

function numeroOuNull(valor) {
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

/**
 * URL de embed do OpenStreetMap para um iframe.
 * - Com marcadores (paradas com latitude/longitude): o enquadramento
 *   cobre todos os pontos, com folga.
 * - Sem coordenadas: centra no ponto informado (ou no Brasil, como
 *   fallback honesto — sem geocodificação, não dá para centrar num
 *   endereço de texto).
 * Não exige chave de API.
 */
function buildOsmEmbedUrl({ latitude, longitude, zoom = 13, marcadores = [] } = {}) {
  const pontos = (Array.isArray(marcadores) ? marcadores : [])
    .map((m) => ({
      latitude: numeroOuNull(m.latitude),
      longitude: numeroOuNull(m.longitude),
    }))
    .filter((m) => m.latitude !== null && m.longitude !== null);
  const centroLat = numeroOuNull(latitude);
  const centroLon = numeroOuNull(longitude);
  if (centroLat !== null && centroLon !== null) {
    pontos.push({ latitude: centroLat, longitude: centroLon });
  }
  let bbox;
  let marcador = "";
  if (pontos.length) {
    const lats = pontos.map((p) => p.latitude);
    const lons = pontos.map((p) => p.longitude);
    const folga = 0.02;
    const minLat = Math.min(...lats) - folga;
    const maxLat = Math.max(...lats) + folga;
    const minLon = Math.min(...lons) - folga;
    const maxLon = Math.max(...lons) + folga;
    bbox = `${minLon},${minLat},${maxLon},${maxLat}`;
    if (pontos.length === 1) {
      marcador = `&marker=${pontos[0].latitude},${pontos[0].longitude}`;
    }
  } else {
    // Sem nenhuma coordenada: vista do Brasil, para o iframe não nascer vazio.
    bbox = "-73.9,-33.7,-34.8,5.3";
  }
  return (
    `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}` +
    `&layer=mapnik${marcador}`
  );
}

/** Link "abrir no mapa" do OpenStreetMap para um ponto. */
function buildOsmLink(latitude, longitude, zoom = 15) {
  const lat = numeroOuNull(latitude);
  const lon = numeroOuNull(longitude);
  if (lat === null || lon === null) return null;
  return `https://www.openstreetmap.org/#map=${zoom}/${lat}/${lon}`;
}

/**
 * Link de rota do Google Maps (modo directions, sem chave de API):
 * origem → paradas em ordem → destino (última parada). Sem paradas, null.
 * Sem coordenadas, o endereço de texto funciona como ponto da rota.
 */
function buildGoogleMapsRouteUrl(paradas = [], origem = "") {
  const destinos = (Array.isArray(paradas) ? paradas : [])
    .map((p) => String(p.endereco || "").trim())
    .filter(Boolean);
  if (!destinos.length) return null;
  const destino = destinos[destinos.length - 1];
  const intermediarias = destinos.slice(0, -1);
  const params = new URLSearchParams({ api: "1", travelmode: "driving" });
  if (String(origem || "").trim()) params.set("origin", String(origem).trim());
  params.set("destination", destino);
  if (intermediarias.length) params.set("waypoints", intermediarias.join("|"));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/** Link de navegação do Google Maps para uma única parada. */
function buildGoogleMapsNavegacaoUrl(parada = {}) {
  const endereco = String(parada.endereco || "").trim();
  const lat = numeroOuNull(parada.latitude);
  const lon = numeroOuNull(parada.longitude);
  if (!endereco && (lat === null || lon === null)) return null;
  const destino = endereco || `${lat},${lon}`;
  const params = new URLSearchParams({
    api: "1",
    destination: destino,
    travelmode: "driving",
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/** Enriquecem uma parada (ou lista) com os links de mapa/navegação. */
function comLinksDeMapa(parada = {}) {
  return {
    ...parada,
    osm_url: buildOsmLink(parada.latitude, parada.longitude),
    navegacao_url: buildGoogleMapsNavegacaoUrl(parada),
  };
}

function comLinksDeMapaLista(paradas = []) {
  const lista = Array.isArray(paradas) ? paradas : [];
  return {
    paradas: lista.map((p) => comLinksDeMapa(p)),
    rota_google_maps_url: buildGoogleMapsRouteUrl(lista),
    mapa_osm_embed_url: buildOsmEmbedUrl({ marcadores: lista }),
  };
}

module.exports = {
  STATUS_ENTREGA,
  TRANSICOES_ENTREGA,
  STATUS_ROTA,
  TRANSICOES_ROTA,
  STATUS_SEPARACAO,
  TRANSICOES_SEPARACAO,
  STATUS_PARADA_ENCERRADA,
  STATUS_ROTA_ATIVA,
  PESO_PRIORIDADE,
  normalizarStatus,
  statusEntregaValido,
  podeTransicionarEntrega,
  transicoesPermitidasEntrega,
  statusRotaValido,
  podeTransicionarRota,
  statusSeparacaoValido,
  podeTransicionarSeparacao,
  pesoPrioridade,
  tempoPrazo,
  estaAtrasado,
  ordenarFilaCozinha,
  filtrarFilaCozinha,
  montarRota,
  anexarParadasAosProntos,
  rotaConcluida,
  rotaEmAndamento,
  buildOsmEmbedUrl,
  buildOsmLink,
  buildGoogleMapsRouteUrl,
  buildGoogleMapsNavegacaoUrl,
  comLinksDeMapa,
  comLinksDeMapaLista,
};
