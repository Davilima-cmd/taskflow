const db = require("../../db");
const { requireCompanyId } = require("../../utils/tenant");

/**
 * Repositório do OMS.
 *
 * - Toda consulta exige `company_id` (fail-closed, isolamento multi-tenant).
 * - Segue o padrão dos outros módulos: SQL em dialeto Postgres ($1,
 *   RETURNING *) traduzido para T-SQL por server/db.js.
 * - Soft delete (`deleted_at`) em todas as tabelas, como na Indústria.
 * - A agenda NÃO tem tabela própria: é uma leitura derivada do doc.
 *   saída (ver listPedidosProntos) — o doc. saída é o que marca o pedido
 *   como pronto para expedição, e a agenda não duplica esse estado.
 */

const OmsRepository = {
  // --------------------------------------------------------------------------
  // Zonas / Áreas / Pontos
  // --------------------------------------------------------------------------
  async listZonas(companyId, filters = {}) {
    const scope = requireCompanyId(companyId, "listar zonas");
    const params = [scope];
    let sqlText = `SELECT * FROM oms_zonas
      WHERE deleted_at IS NULL AND company_id = $1`;
    if (filters.ativa !== undefined && filters.ativa !== "") {
      params.push(filters.ativa === true || filters.ativa === "1" ? 1 : 0);
      sqlText += ` AND ativa = $${params.length}`;
    }
    sqlText += " ORDER BY ordem ASC, nome ASC, id ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async findZonaById(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar zona");
    const { rows } = await db.query(
      "SELECT * FROM oms_zonas WHERE id = $1 AND deleted_at IS NULL AND company_id = $2",
      [id, scope],
    );
    return rows[0] || null;
  },

  async createZona(data) {
    const companyId = requireCompanyId(data.company_id, "criar zona");
    const { rows } = await db.query(
      `INSERT INTO oms_zonas (
         company_id, nome, ordem, ativa, created_at, updated_at
       ) VALUES ($1,$2,$3,$4,GETDATE(),GETDATE())
       RETURNING *`,
      [
        companyId,
        String(data.nome || "").trim(),
        Number(data.ordem || 0),
        data.ativa === false || data.ativa === 0 ? 0 : 1,
      ],
    );
    return rows[0];
  },

  async updateZona(id, companyId, data) {
    const scope = requireCompanyId(companyId, "atualizar zona");
    const fields = ["nome", "ordem", "ativa"];
    const sets = [];
    const params = [];
    fields.forEach((field) => {
      if (data[field] !== undefined) {
        if (field === "ativa") params.push(data[field] ? 1 : 0);
        else if (field === "nome") params.push(String(data[field]).trim());
        else params.push(Number(data[field] || 0));
        sets.push(`${field} = $${params.length}`);
      }
    });
    if (!sets.length) return this.findZonaById(id, scope);
    params.push(id, scope);
    await db.query(
      `UPDATE oms_zonas SET ${sets.join(", ")}, updated_at = GETDATE()
        WHERE id = $${params.length - 1} AND company_id = $${params.length}`,
      params,
    );
    return this.findZonaById(id, scope);
  },

  async softDeleteZona(id, companyId) {
    const scope = requireCompanyId(companyId, "remover zona");
    const { rowCount } = await db.query(
      "UPDATE oms_zonas SET deleted_at = GETDATE(), updated_at = GETDATE() WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL",
      [id, scope],
    );
    return rowCount > 0;
  },

  async listAreas(companyId, filters = {}) {
    const scope = requireCompanyId(companyId, "listar áreas");
    const params = [scope];
    let sqlText = `SELECT * FROM oms_areas
      WHERE deleted_at IS NULL AND company_id = $1`;
    if (filters.zona_id) {
      params.push(Number(filters.zona_id));
      sqlText += ` AND zona_id = $${params.length}`;
    }
    sqlText += " ORDER BY nome ASC, id ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async findAreaById(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar área");
    const { rows } = await db.query(
      "SELECT * FROM oms_areas WHERE id = $1 AND deleted_at IS NULL AND company_id = $2",
      [id, scope],
    );
    return rows[0] || null;
  },

  async createArea(data) {
    const companyId = requireCompanyId(data.company_id, "criar área");
    const { rows } = await db.query(
      `INSERT INTO oms_areas (
         company_id, zona_id, nome, created_at, updated_at
       ) VALUES ($1,$2,$3,GETDATE(),GETDATE())
       RETURNING *`,
      [companyId, data.zona_id, String(data.nome || "").trim()],
    );
    return rows[0];
  },

  async updateArea(id, companyId, data) {
    const scope = requireCompanyId(companyId, "atualizar área");
    const fields = ["zona_id", "nome"];
    const sets = [];
    const params = [];
    fields.forEach((field) => {
      if (data[field] !== undefined) {
        params.push(field === "nome" ? String(data[field]).trim() : data[field]);
        sets.push(`${field} = $${params.length}`);
      }
    });
    if (!sets.length) return this.findAreaById(id, scope);
    params.push(id, scope);
    await db.query(
      `UPDATE oms_areas SET ${sets.join(", ")}, updated_at = GETDATE()
        WHERE id = $${params.length - 1} AND company_id = $${params.length}`,
      params,
    );
    return this.findAreaById(id, scope);
  },

  async softDeleteArea(id, companyId) {
    const scope = requireCompanyId(companyId, "remover área");
    const { rowCount } = await db.query(
      "UPDATE oms_areas SET deleted_at = GETDATE(), updated_at = GETDATE() WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL",
      [id, scope],
    );
    return rowCount > 0;
  },

  async listPontos(companyId, filters = {}) {
    const scope = requireCompanyId(companyId, "listar pontos");
    const params = [scope];
    let sqlText = `SELECT * FROM oms_pontos
      WHERE deleted_at IS NULL AND company_id = $1`;
    if (filters.area_id) {
      params.push(Number(filters.area_id));
      sqlText += ` AND area_id = $${params.length}`;
    }
    if (filters.ativo !== undefined && filters.ativo !== "") {
      params.push(filters.ativo === true || filters.ativo === "1" ? 1 : 0);
      sqlText += ` AND ativo = $${params.length}`;
    }
    sqlText += " ORDER BY nome ASC, id ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async findPontoById(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar ponto");
    const { rows } = await db.query(
      "SELECT * FROM oms_pontos WHERE id = $1 AND deleted_at IS NULL AND company_id = $2",
      [id, scope],
    );
    return rows[0] || null;
  },

  async createPonto(data) {
    const companyId = requireCompanyId(data.company_id, "criar ponto");
    const { rows } = await db.query(
      `INSERT INTO oms_pontos (
         company_id, area_id, cliente_id, nome, endereco,
         latitude, longitude, ativo, created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,GETDATE(),GETDATE())
       RETURNING *`,
      [
        companyId,
        data.area_id ?? null,
        data.cliente_id ?? null,
        String(data.nome || "").trim(),
        data.endereco ? String(data.endereco).trim() : null,
        data.latitude ?? null,
        data.longitude ?? null,
        data.ativo === false || data.ativo === 0 ? 0 : 1,
      ],
    );
    return rows[0];
  },

  async updatePonto(id, companyId, data) {
    const scope = requireCompanyId(companyId, "atualizar ponto");
    const fields = ["area_id", "cliente_id", "nome", "endereco", "latitude", "longitude", "ativo"];
    const sets = [];
    const params = [];
    fields.forEach((field) => {
      if (data[field] !== undefined) {
        if (field === "ativo") params.push(data[field] ? 1 : 0);
        else if (field === "nome" || field === "endereco") {
          params.push(data[field] ? String(data[field]).trim() : null);
        } else params.push(data[field]);
        sets.push(`${field} = $${params.length}`);
      }
    });
    if (!sets.length) return this.findPontoById(id, scope);
    params.push(id, scope);
    await db.query(
      `UPDATE oms_pontos SET ${sets.join(", ")}, updated_at = GETDATE()
        WHERE id = $${params.length - 1} AND company_id = $${params.length}`,
      params,
    );
    return this.findPontoById(id, scope);
  },

  async softDeletePonto(id, companyId) {
    const scope = requireCompanyId(companyId, "remover ponto");
    const { rowCount } = await db.query(
      "UPDATE oms_pontos SET deleted_at = GETDATE(), updated_at = GETDATE() WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL",
      [id, scope],
    );
    return rowCount > 0;
  },

  // --------------------------------------------------------------------------
  // Veículos / Motoristas
  // --------------------------------------------------------------------------
  async listVeiculos(companyId, filters = {}) {
    const scope = requireCompanyId(companyId, "listar veículos");
    const params = [scope];
    let sqlText = `SELECT * FROM oms_veiculos
      WHERE deleted_at IS NULL AND company_id = $1`;
    if (filters.ativo !== undefined && filters.ativo !== "") {
      params.push(filters.ativo === true || filters.ativo === "1" ? 1 : 0);
      sqlText += ` AND ativo = $${params.length}`;
    }
    sqlText += " ORDER BY placa ASC, id ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async findVeiculoById(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar veículo");
    const { rows } = await db.query(
      "SELECT * FROM oms_veiculos WHERE id = $1 AND deleted_at IS NULL AND company_id = $2",
      [id, scope],
    );
    return rows[0] || null;
  },

  async createVeiculo(data) {
    const companyId = requireCompanyId(data.company_id, "criar veículo");
    const { rows } = await db.query(
      `INSERT INTO oms_veiculos (
         company_id, placa, modelo, capacidade_kg, ativo, created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,GETDATE(),GETDATE())
       RETURNING *`,
      [
        companyId,
        String(data.placa || "").trim().toUpperCase(),
        data.modelo ? String(data.modelo).trim() : null,
        data.capacidade_kg ?? null,
        data.ativo === false || data.ativo === 0 ? 0 : 1,
      ],
    );
    return rows[0];
  },

  async updateVeiculo(id, companyId, data) {
    const scope = requireCompanyId(companyId, "atualizar veículo");
    const fields = ["placa", "modelo", "capacidade_kg", "ativo"];
    const sets = [];
    const params = [];
    fields.forEach((field) => {
      if (data[field] !== undefined) {
        if (field === "ativo") params.push(data[field] ? 1 : 0);
        else if (field === "placa") params.push(String(data[field]).trim().toUpperCase());
        else if (field === "modelo") params.push(data[field] ? String(data[field]).trim() : null);
        else params.push(data[field]);
        sets.push(`${field} = $${params.length}`);
      }
    });
    if (!sets.length) return this.findVeiculoById(id, scope);
    params.push(id, scope);
    await db.query(
      `UPDATE oms_veiculos SET ${sets.join(", ")}, updated_at = GETDATE()
        WHERE id = $${params.length - 1} AND company_id = $${params.length}`,
      params,
    );
    return this.findVeiculoById(id, scope);
  },

  async softDeleteVeiculo(id, companyId) {
    const scope = requireCompanyId(companyId, "remover veículo");
    const { rowCount } = await db.query(
      "UPDATE oms_veiculos SET deleted_at = GETDATE(), updated_at = GETDATE() WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL",
      [id, scope],
    );
    return rowCount > 0;
  },

  async listMotoristas(companyId, filters = {}) {
    const scope = requireCompanyId(companyId, "listar motoristas");
    const params = [scope];
    let sqlText = `SELECT * FROM oms_motoristas
      WHERE deleted_at IS NULL AND company_id = $1`;
    if (filters.ativo !== undefined && filters.ativo !== "") {
      params.push(filters.ativo === true || filters.ativo === "1" ? 1 : 0);
      sqlText += ` AND ativo = $${params.length}`;
    }
    sqlText += " ORDER BY nome ASC, id ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async findMotoristaById(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar motorista");
    const { rows } = await db.query(
      "SELECT * FROM oms_motoristas WHERE id = $1 AND deleted_at IS NULL AND company_id = $2",
      [id, scope],
    );
    return rows[0] || null;
  },

  async findMotoristaByUsuarioId(usuarioId, companyId) {
    const scope = requireCompanyId(companyId, "consultar motorista do usuário");
    const { rows } = await db.query(
      `SELECT TOP (1) * FROM oms_motoristas
        WHERE usuario_id = $1 AND deleted_at IS NULL AND company_id = $2 AND ativo = 1
        ORDER BY id ASC`,
      [usuarioId, scope],
    );
    return rows[0] || null;
  },

  async createMotorista(data) {
    const companyId = requireCompanyId(data.company_id, "criar motorista");
    const { rows } = await db.query(
      `INSERT INTO oms_motoristas (
         company_id, usuario_id, veiculo_id, nome, telefone, ativo,
         created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,GETDATE(),GETDATE())
       RETURNING *`,
      [
        companyId,
        data.usuario_id ?? null,
        data.veiculo_id ?? null,
        String(data.nome || "").trim(),
        data.telefone ? String(data.telefone).trim() : null,
        data.ativo === false || data.ativo === 0 ? 0 : 1,
      ],
    );
    return rows[0];
  },

  async updateMotorista(id, companyId, data) {
    const scope = requireCompanyId(companyId, "atualizar motorista");
    const fields = ["usuario_id", "veiculo_id", "nome", "telefone", "ativo"];
    const sets = [];
    const params = [];
    fields.forEach((field) => {
      if (data[field] !== undefined) {
        if (field === "ativo") params.push(data[field] ? 1 : 0);
        else if (field === "nome" || field === "telefone") {
          params.push(data[field] ? String(data[field]).trim() : null);
        } else params.push(data[field]);
        sets.push(`${field} = $${params.length}`);
      }
    });
    if (!sets.length) return this.findMotoristaById(id, scope);
    params.push(id, scope);
    await db.query(
      `UPDATE oms_motoristas SET ${sets.join(", ")}, updated_at = GETDATE()
        WHERE id = $${params.length - 1} AND company_id = $${params.length}`,
      params,
    );
    return this.findMotoristaById(id, scope);
  },

  async softDeleteMotorista(id, companyId) {
    const scope = requireCompanyId(companyId, "remover motorista");
    const { rowCount } = await db.query(
      "UPDATE oms_motoristas SET deleted_at = GETDATE(), updated_at = GETDATE() WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL",
      [id, scope],
    );
    return rowCount > 0;
  },

  // --------------------------------------------------------------------------
  // Agenda — pedidos prontos (doc. saída EMITIDO)
  // --------------------------------------------------------------------------
  /**
   * Pedidos prontos para expedição: todo doc. saída EMITIDO (não
   * excluído) com seu pedido. O endereço de entrega NÃO existe no pedido
   * (tasks não tem endereço; customers também não — ver migration 001):
   * a agenda devolve o endereço do cadastro do cliente quando o pedido
   * tem customer_id ligado a `clientes` pelo nome, e o endereço final
   * fica como snapshot na parada da rota (ver criarRota). Sem endereço
   * conhecido, `endereco_entrega` vem null e o operador/motorista
   * completa na parada.
   */
  async listPedidosProntos(companyId, filters = {}) {
    const scope = requireCompanyId(companyId, "listar agenda de distribuição");
    const params = [scope];
    let sqlText = `
      SELECT d.id AS documento_saida_id, d.pedido_id, d.data_emissao,
             t.title, t.cliente, t.customer_id, t.priority, t.due_date,
             t.status_pagamento, c.name AS customer_name,
             cl.endereco AS endereco_entrega, cl.nome AS cliente_cadastro_nome
        FROM documentos_saida d
       INNER JOIN tasks t ON t.id = d.pedido_id
        LEFT JOIN customers c ON c.id = t.customer_id
        LEFT JOIN clientes cl ON cl.nome = t.cliente AND cl.company_id = $1 AND cl.deleted_at IS NULL
       WHERE d.deleted_at IS NULL AND d.company_id = $1 AND d.status = 'EMITIDO'`;
    if (filters.pedido_id) {
      params.push(Number(filters.pedido_id));
      sqlText += ` AND d.pedido_id = $${params.length}`;
    }
    if (filters.data_rota) {
      params.push(String(filters.data_rota).slice(0, 10));
      sqlText += ` AND CAST(d.data_emissao AS DATE) <= $${params.length}`;
    }
    sqlText += " ORDER BY t.due_date ASC, t.id ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  /**
   * Paradas de rotas ativas (PLANEJADA/EM_ANDAMENTO) — é daqui que a
   * agenda tira o status de entrega atual de cada pedido pronto.
   */
  async listParadasAtivas(companyId) {
    const scope = requireCompanyId(companyId, "listar paradas ativas");
    const { rows } = await db.query(
      `SELECT p.* FROM oms_rota_paradas p
        INNER JOIN oms_rotas r ON r.id = p.rota_id
        WHERE p.deleted_at IS NULL AND r.deleted_at IS NULL
          AND p.company_id = $1 AND r.company_id = $1
          AND r.status IN ('PLANEJADA', 'EM_ANDAMENTO')
        ORDER BY p.id ASC`,
      [scope],
    );
    return rows;
  },

  async findParadaAtivaPorPedido(pedidoId, companyId) {
    const scope = requireCompanyId(companyId, "consultar parada ativa do pedido");
    const { rows } = await db.query(
      `SELECT TOP (1) p.* FROM oms_rota_paradas p
        INNER JOIN oms_rotas r ON r.id = p.rota_id
        WHERE p.deleted_at IS NULL AND r.deleted_at IS NULL
          AND p.company_id = $1 AND r.company_id = $1
          AND p.pedido_id = $2 AND r.status IN ('PLANEJADA', 'EM_ANDAMENTO')
          AND p.status_entrega NOT IN ('ENTREGUE', 'CANCELADO')
        ORDER BY p.id DESC`,
      [scope, pedidoId],
    );
    return rows[0] || null;
  },

  // --------------------------------------------------------------------------
  // Rotas e paradas
  // --------------------------------------------------------------------------
  async listRotas(companyId, filters = {}) {
    const scope = requireCompanyId(companyId, "listar rotas");
    const params = [scope];
    let sqlText = `SELECT * FROM oms_rotas
      WHERE deleted_at IS NULL AND company_id = $1`;
    if (filters.status) {
      params.push(String(filters.status).trim().toUpperCase());
      sqlText += ` AND status = $${params.length}`;
    }
    if (filters.motorista_id) {
      params.push(Number(filters.motorista_id));
      sqlText += ` AND motorista_id = $${params.length}`;
    }
    if (filters.data_rota) {
      params.push(String(filters.data_rota).slice(0, 10));
      sqlText += ` AND data_rota = $${params.length}`;
    }
    sqlText += " ORDER BY data_rota DESC, id DESC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async findRotaById(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar rota");
    const { rows } = await db.query(
      "SELECT * FROM oms_rotas WHERE id = $1 AND deleted_at IS NULL AND company_id = $2",
      [id, scope],
    );
    return rows[0] || null;
  },

  async findRotaAtivaDoMotorista(motoristaId, companyId) {
    const scope = requireCompanyId(companyId, "consultar rota do motorista");
    const { rows } = await db.query(
      `SELECT TOP (1) * FROM oms_rotas
        WHERE deleted_at IS NULL AND company_id = $1 AND motorista_id = $2
          AND status IN ('EM_ANDAMENTO', 'PLANEJADA')
        ORDER BY CASE status WHEN 'EM_ANDAMENTO' THEN 0 ELSE 1 END,
          data_rota ASC, id ASC`,
      [scope, motoristaId],
    );
    return rows[0] || null;
  },

  async createRota(data) {
    const companyId = requireCompanyId(data.company_id, "criar rota");
    const { rows } = await db.query(
      `INSERT INTO oms_rotas (
         company_id, nome, data_rota, zona_id, veiculo_id, motorista_id,
         status, observacoes, created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,GETDATE(),GETDATE())
       RETURNING *`,
      [
        companyId,
        data.nome ? String(data.nome).trim() : null,
        data.data_rota,
        data.zona_id ?? null,
        data.veiculo_id ?? null,
        data.motorista_id ?? null,
        String(data.status || "PLANEJADA").trim().toUpperCase(),
        data.observacoes ?? null,
      ],
    );
    return rows[0];
  },

  async updateRota(id, companyId, data) {
    const scope = requireCompanyId(companyId, "atualizar rota");
    const fields = ["nome", "data_rota", "zona_id", "veiculo_id", "motorista_id", "status", "observacoes"];
    const sets = [];
    const params = [];
    fields.forEach((field) => {
      if (data[field] !== undefined) {
        if (field === "status") params.push(String(data[field]).trim().toUpperCase());
        else if (field === "nome" || field === "observacoes") {
          params.push(data[field] ? String(data[field]).trim() : null);
        } else params.push(data[field]);
        sets.push(`${field} = $${params.length}`);
      }
    });
    if (!sets.length) return this.findRotaById(id, scope);
    params.push(id, scope);
    await db.query(
      `UPDATE oms_rotas SET ${sets.join(", ")}, updated_at = GETDATE()
        WHERE id = $${params.length - 1} AND company_id = $${params.length}`,
      params,
    );
    return this.findRotaById(id, scope);
  },

  async softDeleteRota(id, companyId) {
    const scope = requireCompanyId(companyId, "remover rota");
    const { rowCount } = await db.query(
      "UPDATE oms_rotas SET deleted_at = GETDATE(), updated_at = GETDATE() WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL",
      [id, scope],
    );
    return rowCount > 0;
  },

  async listParadas(rotaId, companyId) {
    const scope = requireCompanyId(companyId, "listar paradas da rota");
    const { rows } = await db.query(
      `SELECT * FROM oms_rota_paradas
        WHERE rota_id = $1 AND deleted_at IS NULL AND company_id = $2
        ORDER BY posicao ASC, id ASC`,
      [rotaId, scope],
    );
    return rows;
  },

  async findParadaById(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar parada");
    const { rows } = await db.query(
      "SELECT * FROM oms_rota_paradas WHERE id = $1 AND deleted_at IS NULL AND company_id = $2",
      [id, scope],
    );
    return rows[0] || null;
  },

  async insertParadas(rotaId, paradas, companyId) {
    const scope = requireCompanyId(companyId, "inserir paradas da rota");
    const criadas = [];
    for (const parada of Array.isArray(paradas) ? paradas : []) {
      const { rows } = await db.query(
        `INSERT INTO oms_rota_paradas (
           company_id, rota_id, pedido_id, documento_saida_id, ponto_id,
           posicao, status_entrega, endereco, latitude, longitude,
           data_entrega_prevista, observacao, created_at, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,GETDATE(),GETDATE())
         RETURNING *`,
        [
          scope,
          rotaId,
          parada.pedido_id,
          parada.documento_saida_id ?? null,
          parada.ponto_id ?? null,
          Number(parada.posicao || 0),
          String(parada.status_entrega || "AGENDADO").trim().toUpperCase(),
          parada.endereco ? String(parada.endereco).trim() : null,
          parada.latitude ?? null,
          parada.longitude ?? null,
          parada.data_entrega_prevista || null,
          parada.observacao ?? null,
        ],
      );
      if (rows[0]) criadas.push(rows[0]);
    }
    return criadas;
  },

  async updateParada(id, companyId, data) {
    const scope = requireCompanyId(companyId, "atualizar parada");
    const fields = ["ponto_id", "posicao", "status_entrega", "endereco", "latitude", "longitude", "data_entrega_prevista", "observacao"];
    const sets = [];
    const params = [];
    fields.forEach((field) => {
      if (data[field] !== undefined) {
        if (field === "status_entrega") params.push(String(data[field]).trim().toUpperCase());
        else if (field === "endereco" || field === "observacao") {
          params.push(data[field] ? String(data[field]).trim() : null);
        } else params.push(data[field]);
        sets.push(`${field} = $${params.length}`);
      }
    });
    if (!sets.length) return this.findParadaById(id, scope);
    // Entrega registrada: carimba a hora da entrega.
    if (String(data.status_entrega || "").trim().toUpperCase() === "ENTREGUE") {
      sets.push("entregue_em = GETDATE()");
    }
    params.push(id, scope);
    await db.query(
      `UPDATE oms_rota_paradas SET ${sets.join(", ")}, updated_at = GETDATE()
        WHERE id = $${params.length - 1} AND company_id = $${params.length}`,
      params,
    );
    return this.findParadaById(id, scope);
  },

  // --------------------------------------------------------------------------
  // Carga / Ordem de separação
  // --------------------------------------------------------------------------
  async listOrdensSeparacao(companyId, filters = {}) {
    const scope = requireCompanyId(companyId, "listar ordens de separação");
    const params = [scope];
    let sqlText = `SELECT * FROM oms_ordens_separacao
      WHERE deleted_at IS NULL AND company_id = $1`;
    if (filters.rota_id) {
      params.push(Number(filters.rota_id));
      sqlText += ` AND rota_id = $${params.length}`;
    }
    if (filters.status) {
      params.push(String(filters.status).trim().toUpperCase());
      sqlText += ` AND status = $${params.length}`;
    }
    sqlText += " ORDER BY created_at DESC, id DESC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async findOrdemSeparacaoById(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar ordem de separação");
    const { rows } = await db.query(
      "SELECT * FROM oms_ordens_separacao WHERE id = $1 AND deleted_at IS NULL AND company_id = $2",
      [id, scope],
    );
    return rows[0] || null;
  },

  async createOrdemSeparacao(data) {
    const companyId = requireCompanyId(data.company_id, "criar ordem de separação");
    const { rows } = await db.query(
      `INSERT INTO oms_ordens_separacao (
         company_id, rota_id, status, responsavel, observacoes,
         created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,GETDATE(),GETDATE())
       RETURNING *`,
      [
        companyId,
        data.rota_id,
        String(data.status || "ABERTA").trim().toUpperCase(),
        data.responsavel ? String(data.responsavel).trim() : null,
        data.observacoes ?? null,
      ],
    );
    return rows[0];
  },

  async updateOrdemSeparacao(id, companyId, data) {
    const scope = requireCompanyId(companyId, "atualizar ordem de separação");
    const fields = ["status", "responsavel", "observacoes"];
    const sets = [];
    const params = [];
    fields.forEach((field) => {
      if (data[field] !== undefined) {
        if (field === "status") params.push(String(data[field]).trim().toUpperCase());
        else params.push(data[field] ? String(data[field]).trim() : null);
        sets.push(`${field} = $${params.length}`);
      }
    });
    if (!sets.length) return this.findOrdemSeparacaoById(id, scope);
    params.push(id, scope);
    await db.query(
      `UPDATE oms_ordens_separacao SET ${sets.join(", ")}, updated_at = GETDATE()
        WHERE id = $${params.length - 1} AND company_id = $${params.length}`,
      params,
    );
    return this.findOrdemSeparacaoById(id, scope);
  },

  async insertOrdemSeparacaoItens(ordemId, itens, companyId) {
    const scope = requireCompanyId(companyId, "inserir itens da separação");
    const criados = [];
    for (const item of Array.isArray(itens) ? itens : []) {
      const { rows } = await db.query(
        `INSERT INTO oms_ordem_separacao_itens (
           ordem_separacao_id, company_id, pedido_id, documento_saida_id,
           product_id, product_name, quantidade, quantidade_separada,
           created_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,GETDATE())
         RETURNING *`,
        [
          ordemId,
          scope,
          item.pedido_id,
          item.documento_saida_id ?? null,
          item.product_id ?? null,
          String(item.product_name || "").trim(),
          Number(item.quantidade || 0),
          Number(item.quantidade_separada || 0),
        ],
      );
      if (rows[0]) criados.push(rows[0]);
    }
    return criados;
  },

  async itensForOrdemSeparacao(ordemId, companyId) {
    const scope = requireCompanyId(companyId, "consultar itens da separação");
    const { rows } = await db.query(
      `SELECT * FROM oms_ordem_separacao_itens
        WHERE ordem_separacao_id = $1 AND company_id = $2
        ORDER BY id ASC`,
      [ordemId, scope],
    );
    return rows;
  },

  async updateOrdemSeparacaoItem(id, companyId, data) {
    const scope = requireCompanyId(companyId, "atualizar item da separação");
    const { rows } = await db.query(
      `UPDATE oms_ordem_separacao_itens
          SET quantidade_separada = $1
        WHERE id = $2 AND company_id = $3
        RETURNING *`,
      [Number(data.quantidade_separada || 0), id, scope],
    );
    return rows[0] || null;
  },

  // --------------------------------------------------------------------------
  // Fila da cozinha — só produção (sem valores, sem pagamento)
  // --------------------------------------------------------------------------
  /**
   * Pedidos para a cozinha: todos os não excluídos cuja coluna não seja
   * de cancelamento. O service ordena/filtra com o domínio e devolve só
   * os campos de produção — valor_total, valor_unitario e
   * status_pagamento NUNCA saem daqui.
   */
  async listFilaCozinha(companyId) {
    const scope = requireCompanyId(companyId, "listar fila da cozinha");
    const { rows } = await db.query(
      `SELECT t.id, t.title, t.cliente, t.customer_id, t.sabor, t.tamanho,
              t.quantidade, t.priority, t.due_date, t.column_id,
              col.name AS column_name, c.name AS customer_name,
              (SELECT COUNT(*) FROM order_items oi WHERE oi.task_id = t.id) AS itens_count,
              CASE WHEN EXISTS (
                SELECT 1 FROM documentos_saida d
                WHERE d.pedido_id = t.id AND d.deleted_at IS NULL AND d.status = 'EMITIDO'
              ) THEN 1 ELSE 0 END AS pronto_para_entrega
         FROM tasks t
         LEFT JOIN [columns] col ON col.id = t.column_id
         LEFT JOIN customers c ON c.id = t.customer_id
        WHERE t.deleted_at IS NULL AND t.company_id = $1
          AND (col.name IS NULL OR LOWER(col.name) NOT LIKE '%cancel%')
        ORDER BY t.created_at DESC`,
      [scope],
    );
    return rows;
  },
};

module.exports = OmsRepository;
