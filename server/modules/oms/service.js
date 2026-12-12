const OmsRepository = require("./repository");
const DocumentosSaidaRepository = require("../documentos_saida/repository");
const PedidosRepository = require("../pedidos/repository");
const EventBus = require("../_events");
const wsHub = require("../_ws");
const {
  STATUS_ROTA_ATIVA,
  podeTransicionarEntrega,
  transicoesPermitidasEntrega,
  podeTransicionarRota,
  podeTransicionarSeparacao,
  montarRota,
  anexarParadasAosProntos,
  rotaConcluida,
  rotaEmAndamento,
  estaAtrasado,
  ordenarFilaCozinha,
  filtrarFilaCozinha,
  comLinksDeMapaLista,
} = require("./domain");

function erro(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

/**
 * Emite a atualização do OMS em tempo real.
 *
 * - WebSocket: sala `company:{id}:oms` (isolada por empresa, como o chat).
 *   ATENÇÃO — a sala só passa a ter ouvintes quando o coordenador aplicar
 *   o `socket.on("oms:join")` em server/index.js (ver relatório do passo):
 *   até lá, o emit não quebra nada, mas ninguém está na sala. As telas
 *   Cozinha/Motorista fazem polling de 30 s como fallback.
 * - EventBus: `oms_*` (mesmo padrão snake_case dos outros módulos).
 */
function emitirOms(companyId, eventoWs, eventoBus, payload = {}) {
  const corpo = { company_id: companyId, ...payload };
  try {
    wsHub.emitToRoom(`company:${companyId}:oms`, eventoWs, {
      ...corpo,
      atualizado_em: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[OMS] Falha ao emitir no WebSocket:", err.message);
  }
  EventBus.emit(eventoBus, corpo);
}

function normalizarTexto(valor) {
  return valor ? String(valor).trim() : null;
}

const OmsService = {
  // --------------------------------------------------------------------------
  // Zonas / Áreas / Pontos
  // --------------------------------------------------------------------------
  async listZonas(user, filters = {}) {
    return OmsRepository.listZonas(user.company_id || null, filters);
  },

  async getZona(user, id) {
    const zona = await OmsRepository.findZonaById(id, user.company_id || null);
    if (!zona) throw erro("Zona não encontrada.", 404);
    return zona;
  },

  async createZona(user, payload = {}) {
    const nome = normalizarTexto(payload.nome);
    if (!nome) throw erro("A zona precisa de nome.");
    return OmsRepository.createZona({
      company_id: user.company_id || null,
      nome,
      ordem: Number(payload.ordem || 0),
      ativa: payload.ativa,
    });
  },

  async updateZona(user, id, payload = {}) {
    const companyId = user.company_id || null;
    const atual = await OmsRepository.findZonaById(id, companyId);
    if (!atual) throw erro("Zona não encontrada.", 404);
    return OmsRepository.updateZona(id, companyId, payload);
  },

  async removeZona(user, id) {
    const removed = await OmsRepository.softDeleteZona(
      id,
      user.company_id || null,
    );
    if (!removed) throw erro("Zona não encontrada.", 404);
    return { ok: true };
  },

  async listAreas(user, filters = {}) {
    return OmsRepository.listAreas(user.company_id || null, filters);
  },

  async getArea(user, id) {
    const area = await OmsRepository.findAreaById(id, user.company_id || null);
    if (!area) throw erro("Área não encontrada.", 404);
    return area;
  },

  async createArea(user, payload = {}) {
    const companyId = user.company_id || null;
    const nome = normalizarTexto(payload.nome);
    if (!nome) throw erro("A área precisa de nome.");
    const zonaId = Number(payload.zona_id || 0) || null;
    if (!zonaId) throw erro("zona_id é obrigatório.");
    const zona = await OmsRepository.findZonaById(zonaId, companyId);
    if (!zona) throw erro("Zona não encontrada.", 404);
    return OmsRepository.createArea({ company_id: companyId, zona_id: zonaId, nome });
  },

  async updateArea(user, id, payload = {}) {
    const companyId = user.company_id || null;
    const atual = await OmsRepository.findAreaById(id, companyId);
    if (!atual) throw erro("Área não encontrada.", 404);
    if (payload.zona_id) {
      const zona = await OmsRepository.findZonaById(
        Number(payload.zona_id),
        companyId,
      );
      if (!zona) throw erro("Zona não encontrada.", 404);
    }
    return OmsRepository.updateArea(id, companyId, payload);
  },

  async removeArea(user, id) {
    const removed = await OmsRepository.softDeleteArea(
      id,
      user.company_id || null,
    );
    if (!removed) throw erro("Área não encontrada.", 404);
    return { ok: true };
  },

  async listPontos(user, filters = {}) {
    return OmsRepository.listPontos(user.company_id || null, filters);
  },

  async getPonto(user, id) {
    const ponto = await OmsRepository.findPontoById(id, user.company_id || null);
    if (!ponto) throw erro("Ponto não encontrado.", 404);
    return ponto;
  },

  async createPonto(user, payload = {}) {
    const companyId = user.company_id || null;
    const nome = normalizarTexto(payload.nome);
    if (!nome) throw erro("O ponto precisa de nome.");
    const areaId = Number(payload.area_id || 0) || null;
    if (areaId) {
      const area = await OmsRepository.findAreaById(areaId, companyId);
      if (!area) throw erro("Área não encontrada.", 404);
    }
    return OmsRepository.createPonto({
      company_id: companyId,
      area_id: areaId,
      cliente_id: Number(payload.cliente_id || 0) || null,
      nome,
      endereco: normalizarTexto(payload.endereco),
      latitude: payload.latitude ?? null,
      longitude: payload.longitude ?? null,
      ativo: payload.ativo,
    });
  },

  async updatePonto(user, id, payload = {}) {
    const companyId = user.company_id || null;
    const atual = await OmsRepository.findPontoById(id, companyId);
    if (!atual) throw erro("Ponto não encontrado.", 404);
    if (payload.area_id) {
      const area = await OmsRepository.findAreaById(
        Number(payload.area_id),
        companyId,
      );
      if (!area) throw erro("Área não encontrada.", 404);
    }
    return OmsRepository.updatePonto(id, companyId, payload);
  },

  async removePonto(user, id) {
    const removed = await OmsRepository.softDeletePonto(
      id,
      user.company_id || null,
    );
    if (!removed) throw erro("Ponto não encontrado.", 404);
    return { ok: true };
  },

  // --------------------------------------------------------------------------
  // Veículos / Motoristas
  // --------------------------------------------------------------------------
  async listVeiculos(user, filters = {}) {
    return OmsRepository.listVeiculos(user.company_id || null, filters);
  },

  async getVeiculo(user, id) {
    const veiculo = await OmsRepository.findVeiculoById(
      id,
      user.company_id || null,
    );
    if (!veiculo) throw erro("Veículo não encontrado.", 404);
    return veiculo;
  },

  async createVeiculo(user, payload = {}) {
    const placa = normalizarTexto(payload.placa);
    if (!placa) throw erro("O veículo precisa de placa.");
    return OmsRepository.createVeiculo({
      company_id: user.company_id || null,
      placa,
      modelo: normalizarTexto(payload.modelo),
      capacidade_kg: payload.capacidade_kg ?? null,
      ativo: payload.ativo,
    });
  },

  async updateVeiculo(user, id, payload = {}) {
    const companyId = user.company_id || null;
    const atual = await OmsRepository.findVeiculoById(id, companyId);
    if (!atual) throw erro("Veículo não encontrado.", 404);
    return OmsRepository.updateVeiculo(id, companyId, payload);
  },

  async removeVeiculo(user, id) {
    const removed = await OmsRepository.softDeleteVeiculo(
      id,
      user.company_id || null,
    );
    if (!removed) throw erro("Veículo não encontrado.", 404);
    return { ok: true };
  },

  async listMotoristas(user, filters = {}) {
    return OmsRepository.listMotoristas(user.company_id || null, filters);
  },

  async getMotorista(user, id) {
    const motorista = await OmsRepository.findMotoristaById(
      id,
      user.company_id || null,
    );
    if (!motorista) throw erro("Motorista não encontrado.", 404);
    return motorista;
  },

  async createMotorista(user, payload = {}) {
    const companyId = user.company_id || null;
    const nome = normalizarTexto(payload.nome);
    if (!nome) throw erro("O motorista precisa de nome.");
    const veiculoId = Number(payload.veiculo_id || 0) || null;
    if (veiculoId) {
      const veiculo = await OmsRepository.findVeiculoById(veiculoId, companyId);
      if (!veiculo) throw erro("Veículo não encontrado.", 404);
    }
    return OmsRepository.createMotorista({
      company_id: companyId,
      usuario_id: Number(payload.usuario_id || 0) || null,
      veiculo_id: veiculoId,
      nome,
      telefone: normalizarTexto(payload.telefone),
      ativo: payload.ativo,
    });
  },

  async updateMotorista(user, id, payload = {}) {
    const companyId = user.company_id || null;
    const atual = await OmsRepository.findMotoristaById(id, companyId);
    if (!atual) throw erro("Motorista não encontrado.", 404);
    if (payload.veiculo_id) {
      const veiculo = await OmsRepository.findVeiculoById(
        Number(payload.veiculo_id),
        companyId,
      );
      if (!veiculo) throw erro("Veículo não encontrado.", 404);
    }
    return OmsRepository.updateMotorista(id, companyId, payload);
  },

  async removeMotorista(user, id) {
    const removed = await OmsRepository.softDeleteMotorista(
      id,
      user.company_id || null,
    );
    if (!removed) throw erro("Motorista não encontrado.", 404);
    return { ok: true };
  },

  // --------------------------------------------------------------------------
  // Agenda de Distribuição — montada por pedido pronto (doc. saída)
  // --------------------------------------------------------------------------
  /**
   * Agenda: todo pedido com doc. saída EMITIDO, com o status de entrega
   * atual (da parada ativa mais recente) anexado. Sem parada ativa, o
   * pedido está AGENDADO — aguardando entrar numa rota.
   */
  async agenda(user, filters = {}) {
    const companyId = user.company_id || null;
    const prontos = await OmsRepository.listPedidosProntos(companyId, filters);
    const paradas = await OmsRepository.listParadasAtivas(companyId);
    let itens = anexarParadasAosProntos(prontos, paradas);
    if (filters.status_entrega) {
      const alvo = String(filters.status_entrega).trim().toUpperCase();
      itens = itens.filter((item) => item.status_entrega === alvo);
    }
    if (filters.rota_id) {
      itens = itens.filter(
        (item) => Number(item.rota_id) === Number(filters.rota_id),
      );
    }
    return {
      gerado_em: new Date().toISOString(),
      total: itens.length,
      itens,
    };
  },

  // --------------------------------------------------------------------------
  // Rotas
  // --------------------------------------------------------------------------
  async listRotas(user, filters = {}) {
    return OmsRepository.listRotas(user.company_id || null, filters);
  },

  async getRota(user, id) {
    const companyId = user.company_id || null;
    const rota = await OmsRepository.findRotaById(id, companyId);
    if (!rota) throw erro("Rota não encontrada.", 404);
    const paradas = await OmsRepository.listParadas(id, companyId);
    const { paradas: paradasComLinks, rota_google_maps_url, mapa_osm_embed_url } =
      comLinksDeMapaLista(paradas);
    let motorista = null;
    let veiculo = null;
    if (rota.motorista_id) {
      motorista = await OmsRepository.findMotoristaById(rota.motorista_id, companyId);
    }
    if (rota.veiculo_id) {
      veiculo = await OmsRepository.findVeiculoById(rota.veiculo_id, companyId);
    }
    return {
      ...rota,
      motorista: motorista ? { id: motorista.id, nome: motorista.nome, telefone: motorista.telefone } : null,
      veiculo: veiculo ? { id: veiculo.id, placa: veiculo.placa, modelo: veiculo.modelo } : null,
      paradas: paradasComLinks,
      rota_google_maps_url,
      mapa_osm_embed_url,
    };
  },

  /**
   * Cria a rota com as paradas montadas por pedido pronto.
   *
   * - `pedidos: [{ pedido_id, ponto_id?, endereco?, latitude?, longitude? }]`
   *   monta a rota só com esses pedidos; sem `pedidos`, `montar_da_agenda`
   *   inclui todos os prontos sem rota ativa.
   * - Cada pedido precisa de doc. saída EMITIDO e não pode já estar numa
   *   rota ativa (PLANEJADA/EM_ANDAMENTO com parada em aberto).
   * - Endereço da parada (snapshot): payload → ponto → endereço do
   *   cadastro do cliente na agenda → null (o motorista/operador
   *   completa depois; tasks e customers não têm endereço no schema).
   */
  async criarRota(user, payload = {}) {
    const companyId = user.company_id || null;
    const dataRota = String(payload.data_rota || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataRota)) {
      throw erro("data_rota é obrigatória (AAAA-MM-DD).");
    }
    const zonaId = Number(payload.zona_id || 0) || null;
    if (zonaId) {
      const zona = await OmsRepository.findZonaById(zonaId, companyId);
      if (!zona) throw erro("Zona não encontrada.", 404);
    }
    const veiculoId = Number(payload.veiculo_id || 0) || null;
    if (veiculoId) {
      const veiculo = await OmsRepository.findVeiculoById(veiculoId, companyId);
      if (!veiculo) throw erro("Veículo não encontrado.", 404);
    }
    const motoristaId = Number(payload.motorista_id || 0) || null;
    if (motoristaId) {
      const motorista = await OmsRepository.findMotoristaById(motoristaId, companyId);
      if (!motorista) throw erro("Motorista não encontrado.", 404);
    }

    let pedidosSolicitados = Array.isArray(payload.pedidos) ? payload.pedidos : [];
    if (!pedidosSolicitados.length && payload.montar_da_agenda) {
      const agenda = await this.agenda(user, {});
      pedidosSolicitados = agenda.itens
        // Só os prontos SEM rota ativa: um pedido com parada AGENDADO
        // numa rota já tem rota (rota_id) e não entra de novo.
        .filter((item) => item.status_entrega === "AGENDADO" && !item.rota_id)
        .map((item) => ({ pedido_id: item.pedido_id }));
    }
    if (!pedidosSolicitados.length) {
      throw erro(
        "A rota precisa de ao menos um pedido pronto (pedidos) ou montar_da_agenda=true com pedidos aguardando rota.",
      );
    }

    // Validação de todos os pedidos ANTES da primeira escrita.
    const paradasBase = [];
    for (const solicitado of pedidosSolicitados) {
      const pedidoId = Number(solicitado.pedido_id || 0);
      if (!pedidoId) throw erro("Cada pedido da rota precisa de pedido_id.");
      const docs = await DocumentosSaidaRepository.list(companyId, {
        pedido_id: pedidoId,
      });
      const doc = (Array.isArray(docs) ? docs : [])
        .filter((d) => String(d.status || "").toUpperCase() === "EMITIDO")
        .sort((a, b) => Number(b.id) - Number(a.id))[0];
      if (!doc) {
        throw erro(
          `Pedido #${pedidoId} sem doc. saída emitido — só pedido pronto entra na rota.`,
        );
      }
      const emRota = await OmsRepository.findParadaAtivaPorPedido(pedidoId, companyId);
      if (emRota) {
        throw erro(
          `Pedido #${pedidoId} já está na rota #${emRota.rota_id} (parada #${emRota.id}).`,
        );
      }
      const pedido = await PedidosRepository.findTask(pedidoId, companyId);
      if (!pedido) throw erro(`Pedido #${pedidoId} não encontrado.`, 404);

      let ponto = null;
      const pontoId = Number(solicitado.ponto_id || 0) || null;
      if (pontoId) {
        ponto = await OmsRepository.findPontoById(pontoId, companyId);
        if (!ponto) throw erro(`Ponto #${pontoId} não encontrado.`, 404);
      }
      // Endereço: payload → ponto → cadastro do cliente (agenda) → null.
      let endereco = normalizarTexto(solicitado.endereco);
      if (!endereco && ponto) endereco = normalizarTexto(ponto.endereco);
      if (!endereco) {
        const agenda = await this.agenda(user, { pedido_id: pedidoId });
        const pronto = (agenda.itens || [])[0];
        endereco = pronto ? normalizarTexto(pronto.endereco_entrega) : null;
      }
      // due_date é VARCHAR no schema (tasks): só vira DATE quando está
      // em AAAA-MM-DD; qualquer outro formato fica null em vez de
      // quebrar a inserção no SQL Server.
      const prazoPedido = String(pedido.due_date || "");
      const dataPrevista = /^\d{4}-\d{2}-\d{2}$/.test(prazoPedido)
        ? prazoPedido.slice(0, 10)
        : null;
      paradasBase.push({
        pedido_id: pedidoId,
        documento_saida_id: doc.id,
        ponto_id: pontoId,
        status_entrega: "AGENDADO",
        endereco,
        latitude: solicitado.latitude ?? (ponto ? ponto.latitude : null) ?? null,
        longitude: solicitado.longitude ?? (ponto ? ponto.longitude : null) ?? null,
        data_entrega_prevista: dataPrevista,
        priority: pedido.priority || "normal",
      });
    }

    const paradasOrdenadas = montarRota(paradasBase);
    const rota = await OmsRepository.createRota({
      company_id: companyId,
      nome: normalizarTexto(payload.nome),
      data_rota: dataRota,
      zona_id: zonaId,
      veiculo_id: veiculoId,
      motorista_id: motoristaId,
      status: "PLANEJADA",
      observacoes: normalizarTexto(payload.observacoes),
    });
    const paradas = await OmsRepository.insertParadas(
      rota.id,
      paradasOrdenadas,
      companyId,
    );
    emitirOms(companyId, "oms:rota_criada", "oms_rota_criada", {
      rota_id: rota.id,
      data_rota: dataRota,
      paradas: paradas.length,
    });
    return { ...rota, paradas };
  },

  async cancelarRota(user, id) {
    const companyId = user.company_id || null;
    const rota = await OmsRepository.findRotaById(id, companyId);
    if (!rota) throw erro("Rota não encontrada.", 404);
    const status = String(rota.status || "").toUpperCase();
    if (!podeTransicionarRota(status, "CANCELADA")) {
      throw erro(`Rota ${status} não pode ser cancelada.`);
    }
    const atualizada = await OmsRepository.updateRota(id, companyId, {
      status: "CANCELADA",
    });
    emitirOms(companyId, "oms:rota_cancelada", "oms_rota_cancelada", {
      rota_id: id,
    });
    return atualizada;
  },

  /**
   * Atualiza o endereço/coordenadas de uma parada (o motorista ou o
   * operador completa o endereço que o pedido não tinha). Não muda o
   * status — para isso, use atualizarEntrega.
   */
  async atualizarParada(user, rotaId, paradaId, payload = {}) {
    const companyId = user.company_id || null;
    const rota = await OmsRepository.findRotaById(rotaId, companyId);
    if (!rota) throw erro("Rota não encontrada.", 404);
    const parada = await OmsRepository.findParadaById(paradaId, companyId);
    if (!parada || Number(parada.rota_id) !== Number(rotaId)) {
      throw erro("Parada não encontrada nesta rota.", 404);
    }
    let ponto = null;
    if (payload.ponto_id) {
      ponto = await OmsRepository.findPontoById(Number(payload.ponto_id), companyId);
      if (!ponto) throw erro("Ponto não encontrado.", 404);
    }
    const dados = {};
    if (payload.ponto_id !== undefined) dados.ponto_id = Number(payload.ponto_id) || null;
    if (payload.endereco !== undefined) dados.endereco = normalizarTexto(payload.endereco);
    if (payload.latitude !== undefined) dados.latitude = payload.latitude;
    if (payload.longitude !== undefined) dados.longitude = payload.longitude;
    if (payload.data_entrega_prevista !== undefined) {
      const dataPrevista = String(payload.data_entrega_prevista || "");
      if (dataPrevista && !/^\d{4}-\d{2}-\d{2}$/.test(dataPrevista)) {
        throw erro("data_entrega_prevista precisa estar em AAAA-MM-DD.");
      }
      dados.data_entrega_prevista = dataPrevista ? dataPrevista.slice(0, 10) : null;
    }
    if (payload.observacao !== undefined) dados.observacao = normalizarTexto(payload.observacao);
    // Sem endereço no payload, herda do ponto informado.
    if (ponto && dados.endereco === undefined) dados.endereco = normalizarTexto(ponto.endereco);
    if (ponto && dados.latitude === undefined) dados.latitude = ponto.latitude;
    if (ponto && dados.longitude === undefined) dados.longitude = ponto.longitude;
    if (!Object.keys(dados).length) return parada;
    return OmsRepository.updateParada(paradaId, companyId, dados);
  },

  /**
   * Avança a entrega na state machine (expedição) e reavalia a rota:
   * - primeira parada fora de AGENDADO → rota EM_ANDAMENTO;
   * - todas as paradas encerradas (ENTREGUE/CANCELADO) → rota CONCLUIDA.
   * Cancelar em rota (EM_ROTA → CANCELADO) exige observacao — é a
   * entrega que não aconteceu (cliente ausente, endereço errado etc.).
   */
  async atualizarEntrega(user, rotaId, paradaId, payload = {}) {
    const companyId = user.company_id || null;
    const rota = await OmsRepository.findRotaById(rotaId, companyId);
    if (!rota) throw erro("Rota não encontrada.", 404);
    const parada = await OmsRepository.findParadaById(paradaId, companyId);
    if (!parada || Number(parada.rota_id) !== Number(rotaId)) {
      throw erro("Parada não encontrada nesta rota.", 404);
    }
    const novoStatus = String(payload.status || payload.status_entrega || "")
      .trim()
      .toUpperCase();
    if (!novoStatus) throw erro("status é obrigatório.");
    const atual = String(parada.status_entrega || "").toUpperCase();
    if (!podeTransicionarEntrega(atual, novoStatus)) {
      throw erro(
        `Entrega ${atual} não pode ir para ${novoStatus}. Transições permitidas: ${transicoesPermitidasEntrega(atual).join(", ") || "nenhuma"}.`,
      );
    }
    if (novoStatus === "CANCELADO" && !normalizarTexto(payload.observacao)) {
      throw erro("Cancelar a entrega exige observacao (motivo).");
    }
    const dados = { status_entrega: novoStatus };
    if (payload.observacao !== undefined) dados.observacao = normalizarTexto(payload.observacao);
    if (payload.latitude !== undefined) dados.latitude = payload.latitude;
    if (payload.longitude !== undefined) dados.longitude = payload.longitude;
    const atualizada = await OmsRepository.updateParada(paradaId, companyId, dados);

    const paradas = await OmsRepository.listParadas(rotaId, companyId);
    const statusRota = String(rota.status || "").toUpperCase();
    if (rotaConcluida(paradas) && statusRota !== "CONCLUIDA") {
      await OmsRepository.updateRota(rotaId, companyId, { status: "CONCLUIDA" });
    } else if (
      rotaEmAndamento(paradas) &&
      statusRota === "PLANEJADA" &&
      podeTransicionarRota(statusRota, "EM_ANDAMENTO")
    ) {
      await OmsRepository.updateRota(rotaId, companyId, { status: "EM_ANDAMENTO" });
    }

    emitirOms(companyId, "oms:entrega_atualizada", "oms_entrega_atualizada", {
      rota_id: Number(rotaId),
      parada_id: Number(paradaId),
      pedido_id: Number(parada.pedido_id),
      status_entrega: novoStatus,
      status_anterior: atual,
    });
    return atualizada;
  },

  // --------------------------------------------------------------------------
  // App do motorista — rota do usuário logado
  // --------------------------------------------------------------------------
  /**
   * Rota do motorista logado: o vínculo é oms_motoristas.usuario_id.
   * Sem vínculo, 404 explícito (o operador precisa vincular o usuário ao
   * motorista). Prioriza a rota EM_ANDAMENTO; senão, a PLANEJADA mais
   * próxima. Sem rota ativa, devolve `rota: null` com 200 e a lista de
   * rotas planejadas do motorista, para a página mostrar "sem rota".
   */
  async rotaDoMotorista(user, rotaId = null) {
    const companyId = user.company_id || null;
    if (rotaId) return this.getRota(user, rotaId);
    const motorista = await OmsRepository.findMotoristaByUsuarioId(
      user.id,
      companyId,
    );
    if (!motorista) {
      throw Object.assign(
        new Error(
          "Usuário sem motorista vinculado. Peça ao operador para vincular seu usuário a um motorista no OMS.",
        ),
        { statusCode: 404 },
      );
    }
    const rota = await OmsRepository.findRotaAtivaDoMotorista(
      motorista.id,
      companyId,
    );
    if (!rota) {
      const planejadas = await OmsRepository.listRotas(companyId, {
        motorista_id: motorista.id,
        status: "PLANEJADA",
      });
      return {
        rota: null,
        motorista: { id: motorista.id, nome: motorista.nome },
        planejadas,
        mensagem: "Sem rota ativa no momento.",
      };
    }
    const detalhe = await this.getRota(user, rota.id);
    return { rota: detalhe, motorista: { id: motorista.id, nome: motorista.nome } };
  },

  // --------------------------------------------------------------------------
  // Carga / Ordem de separação
  // --------------------------------------------------------------------------
  async listOrdensSeparacao(user, filters = {}) {
    return OmsRepository.listOrdensSeparacao(user.company_id || null, filters);
  },

  async getOrdemSeparacao(user, id) {
    const companyId = user.company_id || null;
    const ordem = await OmsRepository.findOrdemSeparacaoById(id, companyId);
    if (!ordem) throw erro("Ordem de separação não encontrada.", 404);
    const itens = await OmsRepository.itensForOrdemSeparacao(id, companyId);
    return { ...ordem, itens };
  },

  /**
   * Abre a ordem de separação da carga de uma rota: um item por item de
   * pedido da rota (via order_items). Só uma ordem em aberto por rota.
   */
  async criarOrdemSeparacao(user, rotaId, payload = {}) {
    const companyId = user.company_id || null;
    const rota = await OmsRepository.findRotaById(rotaId, companyId);
    if (!rota) throw erro("Rota não encontrada.", 404);
    const statusRota = String(rota.status || "").toUpperCase();
    if (!STATUS_ROTA_ATIVA.includes(statusRota)) {
      throw erro(`Rota ${statusRota} não recebe ordem de separação.`);
    }
    const abertas = await OmsRepository.listOrdensSeparacao(companyId, {
      rota_id: rotaId,
    });
    if (
      abertas.some((o) =>
        ["ABERTA", "EM_SEPARACAO"].includes(String(o.status || "").toUpperCase()),
      )
    ) {
      throw erro(`A rota #${rotaId} já tem uma ordem de separação em aberto.`);
    }
    const paradas = await OmsRepository.listParadas(rotaId, companyId);
    if (!paradas.length) throw erro("A rota não tem paradas para separar.");
    const itens = [];
    for (const parada of paradas) {
      const itensPedido = await PedidosRepository.itemsForTask(
        parada.pedido_id,
        companyId,
      );
      for (const item of Array.isArray(itensPedido) ? itensPedido : []) {
        itens.push({
          pedido_id: parada.pedido_id,
          documento_saida_id: parada.documento_saida_id,
          product_id: item.product_id ?? null,
          product_name: item.product_name || item.name || "",
          quantidade: Math.max(parseInt(item.quantity || "1", 10), 1),
          quantidade_separada: 0,
        });
      }
    }
    if (!itens.length) {
      throw erro("Os pedidos da rota não têm itens para separar.");
    }
    const ordem = await OmsRepository.createOrdemSeparacao({
      company_id: companyId,
      rota_id: rotaId,
      status: "ABERTA",
      responsavel: normalizarTexto(payload.responsavel) || (user.name || null),
      observacoes: normalizarTexto(payload.observacoes),
    });
    const itensCriados = await OmsRepository.insertOrdemSeparacaoItens(
      ordem.id,
      itens,
      companyId,
    );
    return { ...ordem, itens: itensCriados };
  },

  async iniciarSeparacao(user, id) {
    const companyId = user.company_id || null;
    const ordem = await OmsRepository.findOrdemSeparacaoById(id, companyId);
    if (!ordem) throw erro("Ordem de separação não encontrada.", 404);
    const status = String(ordem.status || "").toUpperCase();
    if (!podeTransicionarSeparacao(status, "EM_SEPARACAO")) {
      throw erro(`Separação ${status} não pode iniciar.`);
    }
    return OmsRepository.updateOrdemSeparacao(id, companyId, {
      status: "EM_SEPARACAO",
    });
  },

  /**
   * Conclui a separação: marca os itens separados (sem `itens` no
   * payload, separa tudo com a quantidade pedida), fecha a ordem como
   * SEPARADA e move as paradas AGENDADO → SEPARADO (a expedição
   * continua daí: CARREGADO → EM_ROTA → ENTREGUE).
   */
  async concluirSeparacao(user, id, payload = {}) {
    const companyId = user.company_id || null;
    const ordem = await OmsRepository.findOrdemSeparacaoById(id, companyId);
    if (!ordem) throw erro("Ordem de separação não encontrada.", 404);
    const status = String(ordem.status || "").toUpperCase();
    if (!podeTransicionarSeparacao(status, "SEPARADA")) {
      throw erro(`Separação ${status} não pode ser concluída.`);
    }
    const itens = await OmsRepository.itensForOrdemSeparacao(id, companyId);
    const porId = new Map(
      (Array.isArray(payload.itens) ? payload.itens : []).map((item) => [
        Number(item.id),
        Number(item.quantidade_separada ?? item.quantidade ?? 0),
      ]),
    );
    for (const item of itens) {
      const separada = porId.has(Number(item.id))
        ? porId.get(Number(item.id))
        : Number(item.quantidade || 0);
      if (!(separada > 0) || separada > Number(item.quantidade || 0)) {
        throw erro(
          `Item ${item.product_name || item.id}: quantidade_separada inválida (${separada}, pedido: ${item.quantidade}).`,
        );
      }
      await OmsRepository.updateOrdemSeparacaoItem(item.id, companyId, {
        quantidade_separada: separada,
      });
    }
    const atualizada = await OmsRepository.updateOrdemSeparacao(id, companyId, {
      status: "SEPARADA",
    });
    const paradas = await OmsRepository.listParadas(ordem.rota_id, companyId);
    for (const parada of paradas) {
      if (String(parada.status_entrega || "").toUpperCase() === "AGENDADO") {
        await OmsRepository.updateParada(parada.id, companyId, {
          status_entrega: "SEPARADO",
        });
      }
    }
    emitirOms(companyId, "oms:separacao_concluida", "oms_separacao_concluida", {
      rota_id: Number(ordem.rota_id),
      ordem_separacao_id: Number(id),
    });
    return { ...atualizada, itens: await OmsRepository.itensForOrdemSeparacao(id, companyId) };
  },

  async cancelarSeparacao(user, id) {
    const companyId = user.company_id || null;
    const ordem = await OmsRepository.findOrdemSeparacaoById(id, companyId);
    if (!ordem) throw erro("Ordem de separação não encontrada.", 404);
    const status = String(ordem.status || "").toUpperCase();
    if (!podeTransicionarSeparacao(status, "CANCELADA")) {
      throw erro(`Separação ${status} não pode ser cancelada.`);
    }
    return OmsRepository.updateOrdemSeparacao(id, companyId, {
      status: "CANCELADA",
    });
  },

  // --------------------------------------------------------------------------
  // Monitor real-time (expedição/distribuição)
  // --------------------------------------------------------------------------
  /**
   * Monitor: rotas ativas com as paradas e o resumo por status de
   * entrega + quantos pedidos prontos aguardam rota. A atualização em
   * tempo real chega por WebSocket (`oms:*` na sala company:{id}:oms);
   * este endpoint é a leitura inicial e o fallback por polling.
   */
  async monitor(user) {
    const companyId = user.company_id || null;
    const rotas = await OmsRepository.listRotas(companyId, {});
    const ativas = rotas.filter((r) =>
      STATUS_ROTA_ATIVA.includes(String(r.status || "").toUpperCase()),
    );
    const rotasAtivas = [];
    const resumo = {
      AGENDADO: 0,
      SEPARADO: 0,
      CARREGADO: 0,
      EM_ROTA: 0,
      ENTREGUE: 0,
      CANCELADO: 0,
    };
    for (const rota of ativas) {
      const paradas = await OmsRepository.listParadas(rota.id, companyId);
      for (const parada of paradas) {
        const status = String(parada.status_entrega || "AGENDADO").toUpperCase();
        if (resumo[status] !== undefined) resumo[status] += 1;
      }
      rotasAtivas.push({ ...rota, paradas });
    }
    const agenda = await this.agenda(user, {});
    const aguardandoRota = agenda.itens.filter(
      (item) => item.status_entrega === "AGENDADO" && !item.rota_id,
    ).length;
    return {
      gerado_em: new Date().toISOString(),
      resumo,
      aguardando_rota: aguardandoRota,
      total_prontos: agenda.total,
      rotas_ativas: rotasAtivas,
    };
  },

  // --------------------------------------------------------------------------
  // Fila da cozinha — só produção
  // --------------------------------------------------------------------------
  /**
   * Fila da cozinha: pedidos ordenados por prioridade e prazo, sem
   * valores e sem status de pagamento (a resposta não inclui
   * valor_total, valor_unitario nem status_pagamento — o ruído de
   * operação fica fora da tela da cozinha por construção).
   */
  async filaCozinha(user, filtros = {}) {
    const companyId = user.company_id || null;
    const linhas = await OmsRepository.listFilaCozinha(companyId);
    const itens = linhas.map((linha) => ({
      id: Number(linha.id),
      titulo: linha.title || "",
      cliente: linha.cliente || linha.customer_name || "",
      sabor: linha.sabor || "",
      tamanho: linha.tamanho || "",
      quantidade: Number(linha.quantidade || 1),
      priority: String(linha.priority || "normal").toLowerCase(),
      due_date: linha.due_date || null,
      atrasado: estaAtrasado(linha.due_date),
      coluna: linha.column_name || "",
      itens_count: Number(linha.itens_count || 0),
      pronto_para_entrega: Boolean(
        linha.pronto_para_entrega === 1 || linha.pronto_para_entrega === true,
      ),
    }));
    const filtrados = filtrarFilaCozinha(itens, filtros);
    const ordenados = ordenarFilaCozinha(filtrados);
    return {
      gerado_em: new Date().toISOString(),
      total: ordenados.length,
      itens: ordenados,
    };
  },
};

module.exports = {
  ...OmsService,
  emitirOms,
};
