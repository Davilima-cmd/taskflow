/**
 * Fakes do OMS para os testes de fluxo do Passo 7.
 *
 * - `createOmsFake()`: repositório do OMS em memória (zonas, áreas,
 *   pontos, veículos, motoristas, rotas, paradas, ordens de separação e
 *   fila da cozinha) — espelha `server/modules/oms/repository.js` sem
 *   banco. `seedPronto()` alimenta a agenda (pedidos com doc. saída
 *   emitido) e `seedFilaCozinha()` alimenta a fila da cozinha.
 * - `createDocumentosSaidaFake()`: `DocumentosSaidaRepository.list`
 *   em memória (docs EMITIDO por pedido).
 * - Reaproveita `createLedger` / `createPedidosFake` de
 *   `./fluxo-fakes.js` para pedidos, itens e estoque.
 */

const OmsRepository = require("../server/modules/oms/repository");
const DocumentosSaidaRepository = require("../server/modules/documentos_saida/repository");

function createOmsFake() {
  const zonas = new Map();
  const areas = new Map();
  const pontos = new Map();
  const veiculos = new Map();
  const motoristas = new Map();
  const rotas = new Map();
  const paradas = new Map();
  const ordensSeparacao = new Map();
  const ordemItens = new Map();
  const prontos = [];
  const filaCozinha = [];
  let nextId = 1;

  const fake = {
    zonas,
    areas,
    pontos,
    veiculos,
    motoristas,
    rotas,
    paradas,
    ordensSeparacao,
    ordemItens,
    prontos,
    filaCozinha,

    seedPronto(pronto) {
      prontos.push({ ...pronto });
      return prontos[prontos.length - 1];
    },

    seedFilaCozinha(linha) {
      filaCozinha.push({ ...linha });
      return filaCozinha[filaCozinha.length - 1];
    },

    _novaId() {
      return nextId++;
    },

    _insert(map, data) {
      // Valores undefined não sobrescrevem os defaults (o service passa
      // `ativo: undefined` quando o payload não informa — o repositório
      // real normaliza para 1; aqui o default vence).
      const clean = {};
      for (const [key, value] of Object.entries(data || {})) {
        if (value !== undefined) clean[key] = value;
      }
      const row = { id: nextId++, ...clean };
      map.set(row.id, row);
      return { ...row };
    },

    _update(map, id, data) {
      const row = map.get(Number(id));
      if (!row) return null;
      for (const [field, value] of Object.entries(data)) {
        if (value !== undefined) row[field] = value;
      }
      return { ...row };
    },

    _softDelete(map, id) {
      const row = map.get(Number(id));
      if (!row || row.deleted_at) return false;
      row.deleted_at = new Date().toISOString();
      return true;
    },

    _list(map, filters = {}, extra = () => true) {
      return [...map.values()]
        .filter((r) => !r.deleted_at)
        .filter(extra)
        .filter((r) =>
          filters.ativa === undefined || filters.ativa === ""
            ? true
            : Boolean(r.ativa) === (filters.ativa === true || filters.ativa === "1"),
        )
        .map((r) => ({ ...r }));
    },

    // -- Zonas / Áreas / Pontos ---------------------------------------------
    async listZonas(companyId, filters = {}) {
      return fake._list(zonas, filters).sort((a, b) => a.ordem - b.ordem || a.id - b.id);
    },
    async findZonaById(id) {
      const row = zonas.get(Number(id));
      return row && !row.deleted_at ? { ...row } : null;
    },
    async createZona(data) {
      return fake._insert(zonas, {
        ...data,
        ordem: Number(data.ordem || 0),
        ativa: data.ativa === false || data.ativa === 0 ? 0 : 1,
      });
    },
    async updateZona(id, companyId, data) {
      return fake._update(zonas, id, data);
    },
    async softDeleteZona(id) {
      return fake._softDelete(zonas, id);
    },

    async listAreas(companyId, filters = {}) {
      return fake._list(areas, filters, (r) =>
        !filters.zona_id || Number(r.zona_id) === Number(filters.zona_id),
      );
    },
    async findAreaById(id) {
      const row = areas.get(Number(id));
      return row && !row.deleted_at ? { ...row } : null;
    },
    async createArea(data) {
      return fake._insert(areas, data);
    },
    async updateArea(id, companyId, data) {
      return fake._update(areas, id, data);
    },
    async softDeleteArea(id) {
      return fake._softDelete(areas, id);
    },

    async listPontos(companyId, filters = {}) {
      return fake._list(pontos, filters, (r) =>
        !filters.area_id || Number(r.area_id) === Number(filters.area_id),
      );
    },
    async findPontoById(id) {
      const row = pontos.get(Number(id));
      return row && !row.deleted_at ? { ...row } : null;
    },
    async createPonto(data) {
      return fake._insert(pontos, {
        ...data,
        ativo: data.ativo === false || data.ativo === 0 ? 0 : 1,
      });
    },
    async updatePonto(id, companyId, data) {
      return fake._update(pontos, id, data);
    },
    async softDeletePonto(id) {
      return fake._softDelete(pontos, id);
    },

    // -- Veículos / Motoristas ----------------------------------------------
    async listVeiculos(companyId, filters = {}) {
      return fake._list(veiculos, filters);
    },
    async findVeiculoById(id) {
      const row = veiculos.get(Number(id));
      return row && !row.deleted_at ? { ...row } : null;
    },
    async createVeiculo(data) {
      return fake._insert(veiculos, {
        ...data,
        placa: String(data.placa || "").trim().toUpperCase(),
        ativo: data.ativo === false || data.ativo === 0 ? 0 : 1,
      });
    },
    async updateVeiculo(id, companyId, data) {
      return fake._update(veiculos, id, data);
    },
    async softDeleteVeiculo(id) {
      return fake._softDelete(veiculos, id);
    },

    async listMotoristas(companyId, filters = {}) {
      return fake._list(motoristas, filters);
    },
    async findMotoristaById(id) {
      const row = motoristas.get(Number(id));
      return row && !row.deleted_at ? { ...row } : null;
    },
    async findMotoristaByUsuarioId(usuarioId) {
      const found = [...motoristas.values()].find(
        (m) => !m.deleted_at && m.ativo && Number(m.usuario_id) === Number(usuarioId),
      );
      return found ? { ...found } : null;
    },
    async createMotorista(data) {
      return fake._insert(motoristas, {
        ...data,
        ativo: data.ativo === false || data.ativo === 0 ? 0 : 1,
      });
    },
    async updateMotorista(id, companyId, data) {
      return fake._update(motoristas, id, data);
    },
    async softDeleteMotorista(id) {
      return fake._softDelete(motoristas, id);
    },

    // -- Agenda ---------------------------------------------------------------
    async listPedidosProntos(companyId, filters = {}) {
      return prontos
        .filter((p) => !filters.pedido_id || Number(p.pedido_id) === Number(filters.pedido_id))
        .map((p) => ({ ...p }));
    },

    async listParadasAtivas() {
      const rotasAtivas = new Set(
        [...rotas.values()]
          .filter((r) => !r.deleted_at && ["PLANEJADA", "EM_ANDAMENTO"].includes(String(r.status).toUpperCase()))
          .map((r) => r.id),
      );
      return [...paradas.values()]
        .filter((p) => !p.deleted_at && rotasAtivas.has(Number(p.rota_id)))
        .map((p) => ({ ...p }));
    },

    async findParadaAtivaPorPedido(pedidoId) {
      const ativas = await fake.listParadasAtivas();
      const found = ativas
        .filter(
          (p) =>
            Number(p.pedido_id) === Number(pedidoId) &&
            !["ENTREGUE", "CANCELADO"].includes(String(p.status_entrega).toUpperCase()),
        )
        .sort((a, b) => b.id - a.id);
      return found.length ? { ...found[0] } : null;
    },

    // -- Rotas e paradas ------------------------------------------------------
    async listRotas(companyId, filters = {}) {
      return [...rotas.values()]
        .filter((r) => !r.deleted_at)
        .filter((r) => !filters.status || String(r.status).toUpperCase() === String(filters.status).toUpperCase())
        .filter((r) => !filters.motorista_id || Number(r.motorista_id) === Number(filters.motorista_id))
        .filter((r) => !filters.data_rota || String(r.data_rota) === String(filters.data_rota))
        .map((r) => ({ ...r }));
    },

    async findRotaById(id) {
      const row = rotas.get(Number(id));
      return row && !row.deleted_at ? { ...row } : null;
    },

    async findRotaAtivaDoMotorista(motoristaId) {
      const found = [...rotas.values()]
        .filter(
          (r) =>
            !r.deleted_at &&
            Number(r.motorista_id) === Number(motoristaId) &&
            ["EM_ANDAMENTO", "PLANEJADA"].includes(String(r.status).toUpperCase()),
        )
        .sort((a, b) => {
          const ordem = (s) => (String(s).toUpperCase() === "EM_ANDAMENTO" ? 0 : 1);
          return ordem(a.status) - ordem(b.status) || String(a.data_rota).localeCompare(String(b.data_rota)) || a.id - b.id;
        });
      return found.length ? { ...found[0] } : null;
    },

    async createRota(data) {
      return fake._insert(rotas, { status: "PLANEJADA", ...data });
    },

    async updateRota(id, companyId, data) {
      return fake._update(rotas, id, data);
    },

    async softDeleteRota(id) {
      return fake._softDelete(rotas, id);
    },

    async listParadas(rotaId) {
      return [...paradas.values()]
        .filter((p) => !p.deleted_at && Number(p.rota_id) === Number(rotaId))
        .sort((a, b) => a.posicao - b.posicao || a.id - b.id)
        .map((p) => ({ ...p }));
    },

    async findParadaById(id) {
      const row = paradas.get(Number(id));
      return row && !row.deleted_at ? { ...row } : null;
    },

    async insertParadas(rotaId, lista) {
      return (Array.isArray(lista) ? lista : []).map((parada) =>
        fake._insert(paradas, {
          rota_id: rotaId,
          status_entrega: "AGENDADO",
          ...parada,
        }),
      );
    },

    async updateParada(id, companyId, data) {
      const row = paradas.get(Number(id));
      if (!row) return null;
      const atualizado = fake._update(paradas, id, data);
      if (String(data.status_entrega || "").toUpperCase() === "ENTREGUE") {
        row.entregue_em = new Date().toISOString();
        atualizado.entregue_em = row.entregue_em;
      }
      return atualizado;
    },

    // -- Separação ------------------------------------------------------------
    async listOrdensSeparacao(companyId, filters = {}) {
      return [...ordensSeparacao.values()]
        .filter((o) => !o.deleted_at)
        .filter((o) => !filters.rota_id || Number(o.rota_id) === Number(filters.rota_id))
        .filter((o) => !filters.status || String(o.status).toUpperCase() === String(filters.status).toUpperCase())
        .map((o) => ({ ...o }));
    },

    async findOrdemSeparacaoById(id) {
      const row = ordensSeparacao.get(Number(id));
      return row && !row.deleted_at ? { ...row } : null;
    },

    async createOrdemSeparacao(data) {
      return fake._insert(ordensSeparacao, { status: "ABERTA", ...data });
    },

    async updateOrdemSeparacao(id, companyId, data) {
      return fake._update(ordensSeparacao, id, data);
    },

    async insertOrdemSeparacaoItens(ordemId, itens) {
      return (Array.isArray(itens) ? itens : []).map((item) =>
        fake._insert(ordemItens, {
          ordem_separacao_id: ordemId,
          quantidade_separada: 0,
          ...item,
        }),
      );
    },

    async itensForOrdemSeparacao(ordemId) {
      return [...ordemItens.values()]
        .filter((i) => Number(i.ordem_separacao_id) === Number(ordemId))
        .sort((a, b) => a.id - b.id)
        .map((i) => ({ ...i }));
    },

    async updateOrdemSeparacaoItem(id, companyId, data) {
      return fake._update(ordemItens, id, data);
    },

    // -- Fila da cozinha --------------------------------------------------------
    async listFilaCozinha() {
      return filaCozinha.map((linha) => ({ ...linha }));
    },
  };

  function install() {
    const saved = [];
    const patch = (obj, name, fn) => {
      saved.push([obj, name, obj[name]]);
      obj[name] = fn;
    };
    for (const name of Object.keys(fake)) {
      if (typeof fake[name] === "function" && !name.startsWith("_") && name !== "install" && name !== "seedPronto" && name !== "seedFilaCozinha") {
        patch(OmsRepository, name, fake[name]);
      }
    }
    return () => {
      for (const [obj, name, original] of saved.reverse()) {
        obj[name] = original;
      }
    };
  }

  return { ...fake, install };
}

/** `DocumentosSaidaRepository.list` em memória (docs por pedido). */
function createDocumentosSaidaFake() {
  const docs = [];
  let nextId = 500;

  const fake = {
    docs,

    seed(doc) {
      const seeded = { id: nextId++, status: "EMITIDO", ...doc };
      docs.push(seeded);
      return { ...seeded };
    },

    async list(companyId, filters = {}) {
      return docs
        .filter((d) => !filters.pedido_id || Number(d.pedido_id) === Number(filters.pedido_id))
        .filter((d) => !filters.status || String(d.status).toUpperCase() === String(filters.status).toUpperCase())
        .map((d) => ({ ...d }));
    },
  };

  function install() {
    const saved = [DocumentosSaidaRepository, "list", DocumentosSaidaRepository.list];
    DocumentosSaidaRepository.list = fake.list;
    return () => {
      DocumentosSaidaRepository.list = saved[2];
    };
  }

  return { ...fake, install };
}

module.exports = {
  createOmsFake,
  createDocumentosSaidaFake,
};
