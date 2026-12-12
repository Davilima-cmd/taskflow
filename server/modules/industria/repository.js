const db = require("../../db");
const { requireCompanyId } = require("../../utils/tenant");

/**
 * Repositório da Indústria.
 *
 * - Toda consulta exige `company_id` (fail-closed, isolamento multi-tenant).
 * - Segue o padrão dos outros módulos: SQL em dialeto Postgres ($1,
 *   RETURNING *) traduzido para T-SQL por server/db.js.
 */

const IndustriaRepository = {
  // --------------------------------------------------------------------------
  // Fichas técnicas
  // --------------------------------------------------------------------------
  async listFichas(companyId, filters = {}) {
    const scope = requireCompanyId(companyId, "listar fichas técnicas");
    const params = [scope];
    let sqlText = `SELECT * FROM fichas_tecnicas
      WHERE deleted_at IS NULL AND company_id = $1`;
    if (filters.produto_id) {
      params.push(Number(filters.produto_id));
      sqlText += ` AND produto_id = $${params.length}`;
    }
    if (filters.ativa !== undefined && filters.ativa !== "") {
      params.push(filters.ativa === true || filters.ativa === "1" ? 1 : 0);
      sqlText += ` AND ativa = $${params.length}`;
    }
    sqlText += " ORDER BY produto_id ASC, versao DESC, id DESC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async findFichaById(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar ficha técnica");
    const { rows } = await db.query(
      "SELECT * FROM fichas_tecnicas WHERE id = $1 AND deleted_at IS NULL AND company_id = $2",
      [id, scope],
    );
    return rows[0] || null;
  },

  async findFichaAtivaPorProduto(produtoId, companyId) {
    const scope = requireCompanyId(
      companyId,
      "consultar ficha técnica do produto",
    );
    const { rows } = await db.query(
      `SELECT TOP (1) * FROM fichas_tecnicas
        WHERE deleted_at IS NULL AND company_id = $1 AND produto_id = $2 AND ativa = 1
        ORDER BY versao DESC, id DESC`,
      [scope, produtoId],
    );
    return rows[0] || null;
  },

  async maxVersaoFicha(produtoId, companyId) {
    const scope = requireCompanyId(companyId, "consultar versão da ficha");
    const { rows } = await db.query(
      `SELECT COALESCE(MAX(versao), 0) AS versao FROM fichas_tecnicas
        WHERE deleted_at IS NULL AND company_id = $1 AND produto_id = $2`,
      [scope, produtoId],
    );
    return Number((rows[0] && rows[0].versao) || 0);
  },

  async createFicha(data) {
    const companyId = requireCompanyId(data.company_id, "criar ficha técnica");
    const { rows } = await db.query(
      `INSERT INTO fichas_tecnicas (
         company_id, produto_id, nome, versao, ativa,
         observacoes, created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,GETDATE(),GETDATE())
       RETURNING *`,
      [
        companyId,
        data.produto_id,
        data.nome ? String(data.nome).trim() : null,
        Number(data.versao || 1),
        data.ativa === false ? 0 : 1,
        data.observacoes ?? null,
      ],
    );
    return rows[0];
  },

  async desativarFichasProduto(produtoId, companyId) {
    const scope = requireCompanyId(companyId, "desativar fichas do produto");
    const { rowCount } = await db.query(
      `UPDATE fichas_tecnicas SET ativa = 0, updated_at = GETDATE()
        WHERE company_id = $1 AND produto_id = $2 AND ativa = 1 AND deleted_at IS NULL`,
      [scope, produtoId],
    );
    return rowCount || 0;
  },

  async updateFicha(id, companyId, data) {
    const scope = requireCompanyId(companyId, "atualizar ficha técnica");
    const fields = ["nome", "observacoes", "ativa"];
    const sets = [];
    const params = [];
    fields.forEach((field) => {
      if (data[field] !== undefined) {
        if (field === "ativa") {
          params.push(data[field] ? 1 : 0);
        } else {
          params.push(data[field]);
        }
        sets.push(`${field} = $${params.length}`);
      }
    });
    if (!sets.length) return this.findFichaById(id, scope);
    params.push(id, scope);
    await db.query(
      `UPDATE fichas_tecnicas SET ${sets.join(", ")}, updated_at = GETDATE()
        WHERE id = $${params.length - 1} AND company_id = $${params.length}`,
      params,
    );
    return this.findFichaById(id, scope);
  },

  async softDeleteFicha(id, companyId) {
    const scope = requireCompanyId(companyId, "remover ficha técnica");
    const { rowCount } = await db.query(
      "UPDATE fichas_tecnicas SET deleted_at = GETDATE(), updated_at = GETDATE() WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL",
      [id, scope],
    );
    return rowCount > 0;
  },

  async insertFichaInsumos(fichaId, insumos, companyId) {
    const scope = requireCompanyId(companyId, "inserir insumos da ficha");
    const criados = [];
    for (const insumo of Array.isArray(insumos) ? insumos : []) {
      const { rows } = await db.query(
        `INSERT INTO ficha_tecnica_insumos (
           ficha_tecnica_id, company_id, insumo_produto_id,
           quantidade_por_unidade, unidade, created_at
         ) VALUES ($1,$2,$3,$4,$5,GETDATE())
         RETURNING *`,
        [
          fichaId,
          scope,
          Number(insumo.insumo_produto_id),
          Number(insumo.quantidade_por_unidade || 0),
          insumo.unidade ? String(insumo.unidade).trim() : null,
        ],
      );
      if (rows[0]) criados.push(rows[0]);
    }
    return criados;
  },

  async insumosForFicha(fichaId, companyId) {
    const scope = requireCompanyId(companyId, "consultar insumos da ficha");
    const { rows } = await db.query(
      `SELECT * FROM ficha_tecnica_insumos
        WHERE ficha_tecnica_id = $1 AND company_id = $2
        ORDER BY id ASC`,
      [fichaId, scope],
    );
    return rows;
  },

  async replaceFichaInsumos(fichaId, insumos, companyId) {
    const scope = requireCompanyId(companyId, "substituir insumos da ficha");
    await db.query(
      "DELETE FROM ficha_tecnica_insumos WHERE ficha_tecnica_id = $1 AND company_id = $2",
      [fichaId, scope],
    );
    return this.insertFichaInsumos(fichaId, insumos, companyId);
  },

  // --------------------------------------------------------------------------
  // Ordens de produção
  // --------------------------------------------------------------------------
  async listOrdens(companyId, filters = {}) {
    const scope = requireCompanyId(companyId, "listar ordens de produção");
    const params = [scope];
    let sqlText = `SELECT * FROM ordens_producao
      WHERE deleted_at IS NULL AND company_id = $1`;
    if (filters.status) {
      params.push(String(filters.status).trim().toUpperCase());
      sqlText += ` AND status = $${params.length}`;
    }
    if (filters.pedido_id) {
      params.push(Number(filters.pedido_id));
      sqlText += ` AND pedido_id = $${params.length}`;
    }
    if (filters.produto_id) {
      params.push(Number(filters.produto_id));
      sqlText += ` AND produto_id = $${params.length}`;
    }
    sqlText += " ORDER BY created_at DESC, id DESC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async findOrdemById(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar ordem de produção");
    const { rows } = await db.query(
      "SELECT * FROM ordens_producao WHERE id = $1 AND deleted_at IS NULL AND company_id = $2",
      [id, scope],
    );
    return rows[0] || null;
  },

  async createOrdem(data) {
    const companyId = requireCompanyId(
      data.company_id,
      "criar ordem de produção",
    );
    const { rows } = await db.query(
      `INSERT INTO ordens_producao (
         company_id, pedido_id, produto_id, quantidade,
         quantidade_finalizada, status, observacoes, created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,GETDATE(),GETDATE())
       RETURNING *`,
      [
        companyId,
        data.pedido_id ?? null,
        data.produto_id,
        Number(data.quantidade || 0),
        Number(data.quantidade_finalizada || 0),
        String(data.status || "ABERTA").trim().toUpperCase(),
        data.observacoes ?? null,
      ],
    );
    return rows[0];
  },

  async updateOrdem(id, companyId, data) {
    const scope = requireCompanyId(companyId, "atualizar ordem de produção");
    const fields = ["status", "quantidade_finalizada", "observacoes"];
    const sets = [];
    const params = [];
    fields.forEach((field) => {
      if (data[field] !== undefined) {
        params.push(
          field === "status"
            ? String(data[field]).trim().toUpperCase()
            : data[field],
        );
        sets.push(`${field} = $${params.length}`);
      }
    });
    if (!sets.length) return this.findOrdemById(id, scope);
    params.push(id, scope);
    await db.query(
      `UPDATE ordens_producao SET ${sets.join(", ")}, updated_at = GETDATE()
        WHERE id = $${params.length - 1} AND company_id = $${params.length}`,
      params,
    );
    return this.findOrdemById(id, scope);
  },

  async listOrdensAbertas(companyId) {
    const scope = requireCompanyId(
      companyId,
      "listar ordens de produção em aberto",
    );
    const { rows } = await db.query(
      `SELECT * FROM ordens_producao
        WHERE deleted_at IS NULL AND company_id = $1
          AND status IN ('ABERTA', 'EM_PRODUCAO')
        ORDER BY created_at ASC, id ASC`,
      [scope],
    );
    return rows;
  },

  async replaceOrdemInsumos(ordemId, insumos, companyId) {
    const scope = requireCompanyId(
      companyId,
      "substituir insumos calculados da ordem",
    );
    await db.query(
      "DELETE FROM ordem_producao_insumos WHERE ordem_producao_id = $1 AND company_id = $2",
      [ordemId, scope],
    );
    const criados = [];
    for (const insumo of Array.isArray(insumos) ? insumos : []) {
      const { rows } = await db.query(
        `INSERT INTO ordem_producao_insumos (
           ordem_producao_id, company_id, insumo_produto_id,
           quantidade_necessaria, quantidade_disponivel, quantidade_falta,
           created_at
         ) VALUES ($1,$2,$3,$4,$5,$6,GETDATE())
         RETURNING *`,
        [
          ordemId,
          scope,
          Number(insumo.insumo_produto_id),
          Number(insumo.quantidade_necessaria || 0),
          Number(insumo.quantidade_disponivel || 0),
          Number(insumo.quantidade_falta || 0),
        ],
      );
      if (rows[0]) criados.push(rows[0]);
    }
    return criados;
  },

  async insumosForOrdem(ordemId, companyId) {
    const scope = requireCompanyId(
      companyId,
      "consultar insumos calculados da ordem",
    );
    const { rows } = await db.query(
      `SELECT * FROM ordem_producao_insumos
        WHERE ordem_producao_id = $1 AND company_id = $2
        ORDER BY id ASC`,
      [ordemId, scope],
    );
    return rows;
  },

  // --------------------------------------------------------------------------
  // Apontamentos de produção
  // --------------------------------------------------------------------------
  async createApontamento(data) {
    const companyId = requireCompanyId(
      data.company_id,
      "registrar apontamento de produção",
    );
    const { rows } = await db.query(
      `INSERT INTO apontamentos_producao (
         company_id, ordem_producao_id, quantidade_finalizada,
         armazem_id, usuario_id, data_apontamento, observacoes, created_at
       ) VALUES ($1,$2,$3,$4,$5,GETDATE(),$6,GETDATE())
       RETURNING *`,
      [
        companyId,
        data.ordem_producao_id,
        Number(data.quantidade_finalizada || 0),
        data.armazem_id ?? null,
        data.usuario_id ?? null,
        data.observacoes ?? null,
      ],
    );
    return rows[0];
  },

  async apontamentosForOrdem(ordemId, companyId) {
    const scope = requireCompanyId(
      companyId,
      "consultar apontamentos da ordem",
    );
    const { rows } = await db.query(
      `SELECT * FROM apontamentos_producao
        WHERE ordem_producao_id = $1 AND company_id = $2
        ORDER BY created_at ASC, id ASC`,
      [ordemId, scope],
    );
    return rows;
  },

  /**
   * Quantidade finalizada de um produto em todas as ordens da empresa.
   * Mesma conta que `verificarOrdemProducao` (documentos_saida) faz por
   * SQL direto — o doc. saída desconta o que já saiu em outros documentos.
   */
  async totalFinalizadoPorProduto(produtoId, companyId) {
    const scope = requireCompanyId(
      companyId,
      "consultar produção finalizada do produto",
    );
    const { rows } = await db.query(
      `SELECT COALESCE(SUM(a.quantidade_finalizada), 0) AS finalizado
         FROM apontamentos_producao a
        INNER JOIN ordens_producao o ON o.id = a.ordem_producao_id
        WHERE o.company_id = $1 AND o.produto_id = $2`,
      [scope, produtoId],
    );
    return Number((rows[0] && rows[0].finalizado) || 0);
  },
};

module.exports = IndustriaRepository;
