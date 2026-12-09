const db = require("../../db");
const { requireCompanyId } = require("../../utils/tenant");

// ?????????????????????????????????????????????????????????????????????????
// ?? CONCILIAÇÃO BANCÁRIA ? importações OFX e casamento com títulos
// Isolamento: fail-closed. Nenhuma leitura/escrita sem company_id.
// Status da linha OFX: PENDENTE | SUGERIDO | CASADO | IGNORADO.
// ?????????????????????????????????????????????????????????????????????????
const ConciliacaoRepository = {
  async criarImportacao({
    companyId,
    nomeArquivo = null,
    banco = null,
    conta = null,
    dataInicio = null,
    dataFim = null,
    totalLinhas = 0,
  }) {
    const scope = requireCompanyId(companyId, "registrar importacao OFX");
    const { rows } = await db.query(
      `INSERT INTO ofx_imports (
        company_id, nome_arquivo, banco, conta, data_inicio, data_fim,
        total_linhas
      ) VALUES ($1,$2,$3,$4,$5,$6,$7)
      RETURNING *`,
      [scope, nomeArquivo, banco, conta, dataInicio, dataFim, totalLinhas],
    );
    return rows[0];
  },

  async listarImportacoes({ companyId, limit = 50 }) {
    const scope = requireCompanyId(companyId, "listar importacoes OFX");
    const { rows } = await db.query(
      `SELECT * FROM ofx_imports WHERE company_id = $1
       ORDER BY created_at DESC LIMIT ${Math.min(Math.max(parseInt(limit, 10) || 50, 1), 500)}`,
      [scope],
    );
    return rows;
  },

  async inserirLinhas(importId, companyId, linhas = []) {
    const scope = requireCompanyId(companyId, "importar linhas OFX");
    const inserted = [];
    for (const linha of linhas) {
      const { rows } = await db.query(
        `INSERT INTO ofx_linhas (
          ofx_import_id, company_id, numero_conta, fitid, tipo, data,
          valor, descricao, memo
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        RETURNING *`,
        [
          importId,
          scope,
          linha.conta || null,
          linha.fitid || null,
          linha.tipo || null,
          linha.data || null,
          linha.valor,
          linha.nome || null,
          linha.memo || null,
        ],
      );
      if (rows[0]) inserted.push(rows[0]);
    }
    return inserted;
  },

  /** FITIDs já importados para a conta (para não duplicar a importação). */
  async fitidsExistentes(companyId, conta, fitids = []) {
    const scope = requireCompanyId(companyId, "verificar linhas OFX");
    const limpos = [...new Set((fitids || []).filter(Boolean))];
    if (!limpos.length) return new Set();
    const params = [scope];
    let contaClause = "numero_conta IS NULL";
    if (conta) {
      params.push(conta);
      contaClause = `numero_conta = $${params.length}`;
    }
    const placeholders = limpos.map((fitid) => {
      params.push(fitid);
      return `$${params.length}`;
    });
    const { rows } = await db.query(
      `SELECT fitid FROM ofx_linhas
       WHERE company_id = $1 AND ${contaClause}
       AND fitid IN (${placeholders.join(", ")})`,
      params,
    );
    return new Set(rows.map((row) => String(row.fitid)));
  },

  async listarLinhas({ companyId, status = null, importId = null, limit = 500 }) {
    const scope = requireCompanyId(companyId, "listar linhas OFX");
    const params = [scope];
    let sqlText = "SELECT * FROM ofx_linhas WHERE company_id = $1";
    if (status) {
      params.push(String(status).toUpperCase());
      sqlText += ` AND status = $${params.length}`;
    }
    if (importId) {
      params.push(importId);
      sqlText += ` AND ofx_import_id = $${params.length}`;
    }
    sqlText += ` ORDER BY data DESC, id DESC LIMIT ${Math.min(Math.max(parseInt(limit, 10) || 500, 1), 2000)}`;
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async buscarLinha(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar linha OFX");
    const { rows } = await db.query(
      "SELECT * FROM ofx_linhas WHERE id = $1 AND company_id = $2",
      [id, scope],
    );
    return rows[0] || null;
  },

  async salvarSugestao(linhaId, companyId, tituloId, motivo) {
    const scope = requireCompanyId(companyId, "sugerir casamento OFX");
    // UPDATE sem RETURNING (o adaptador db.js não devolve linha de
    // UPDATE): confere o rowCount e relê a linha — mesmo padrão de
    // FinanceiroRepository.update.
    const { rowCount } = await db.query(
      `UPDATE ofx_linhas
       SET status = $1, sugestao_financial_record_id = $2, sugestao_motivo = $3
       WHERE id = $4 AND company_id = $5 AND status IN ('PENDENTE', 'SUGERIDO')`,
      ["SUGERIDO", tituloId, motivo || null, linhaId, scope],
    );
    if (!rowCount) return null;
    return this.buscarLinha(linhaId, scope);
  },

  async marcarCasada(linhaId, companyId, tituloId) {
    const scope = requireCompanyId(companyId, "confirmar casamento OFX");
    const { rowCount } = await db.query(
      `UPDATE ofx_linhas
       SET status = $1, financial_record_id = $2, conciliado_em = GETDATE()
       WHERE id = $3 AND company_id = $4 AND status IN ('PENDENTE', 'SUGERIDO')`,
      ["CASADO", tituloId, linhaId, scope],
    );
    if (!rowCount) return null;
    return this.buscarLinha(linhaId, scope);
  },

  async marcarIgnorada(linhaId, companyId, observacao = null) {
    const scope = requireCompanyId(companyId, "rejeitar casamento OFX");
    const { rowCount } = await db.query(
      `UPDATE ofx_linhas
       SET status = $1, observacao = $2
       WHERE id = $3 AND company_id = $4 AND status IN ('PENDENTE', 'SUGERIDO')`,
      ["IGNORADO", observacao || null, linhaId, scope],
    );
    if (!rowCount) return null;
    return this.buscarLinha(linhaId, scope);
  },

  /** Volta uma linha IGNORADA ou SUGERIDO para PENDENTE. CASADO não reabre. */
  async reabrir(linhaId, companyId) {
    const scope = requireCompanyId(companyId, "reabrir linha OFX");
    const { rowCount } = await db.query(
      `UPDATE ofx_linhas
       SET status = $1, sugestao_financial_record_id = NULL, sugestao_motivo = NULL
       WHERE id = $2 AND company_id = $3 AND status IN ('IGNORADO', 'SUGERIDO')`,
      ["PENDENTE", linhaId, scope],
    );
    if (!rowCount) return null;
    return this.buscarLinha(linhaId, scope);
  },
};

module.exports = ConciliacaoRepository;
