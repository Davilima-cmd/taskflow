const db = require("../../db");

// ?????????????????????????????????????????????????????????????????????????
// ?? M?DULO PDV ? Ponto de Venda / Caixa
//
// Cadastro de cliente: `clientes` é o cadastro único (módulo Integração,
// Passo 5). A tabela legada `customers` só era usada aqui; as linhas sem
// equivalente em `clientes` foram copiadas pela migration 008 e o PDV
// passa a ler/escrever `clientes`. Os campos são devolvidos com os nomes
// que o frontend já usa (name/phone/notes) para não quebrar o Pdv.jsx.
//
// OPERACAO DE LOJA (Passo 9): modulo isolado - venda de balcao fora da
// ideia original (producao + entrega + autoatendimento). Decisao pendente
// para o Davi: manter isolado ou remover (ver docs/operacao-de-loja.md).
// ?????????????????????????????????????????????????????????????????????????
const PdvRepository = {
  async products(companyId) {
    const params = [];
    let sqlText =
      "SELECT id, name, price, category, image_url, description FROM products WHERE deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $1";
    }
    sqlText += " ORDER BY name ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async customers(companyId, search = null) {
    const params = [];
    let sqlText =
      "SELECT id, nome AS name, telefone AS phone, email, observacoes AS notes, company_id FROM clientes WHERE deleted_at IS NULL AND COALESCE(status, 'ativo') = 'ativo'";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $1";
    }
    if (search) {
      const term = `%${search}%`;
      params.push(term, term);
      const last = params.length;
      sqlText += ` AND (nome LIKE $${last - 1} OR telefone LIKE $${last})`;
    }
    sqlText += " ORDER BY nome ASC LIMIT 20";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async createCustomer(data) {
    const { rows } = await db.query(
      `INSERT INTO clientes (tenant_id, company_id, nome, telefone, email, observacoes, status, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,'ativo',GETDATE(),GETDATE()) RETURNING *`,
      [
        data.company_id,
        data.company_id,
        String(data.name || "").trim(),
        data.phone || "",
        data.email || "",
        data.notes || "",
      ],
    );
    const created = rows[0];
    if (!created) return null;
    // Mesmo formato que customers() devolve (o Pdv.jsx usa name/phone).
    return {
      ...created,
      name: created.nome,
      phone: created.telefone,
      notes: created.observacoes,
    };
  },

  async sellers(companyId) {
    const params = [];
    let sqlText =
      "SELECT id, name, commission_rate FROM sellers WHERE deleted_at IS NULL AND is_active = 1";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $1";
    }
    sqlText += " ORDER BY name ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async dailySummary(companyId) {
    const params = [new Date().toISOString().slice(0, 10)];
    let clause = "";
    if (companyId) {
      params.push(companyId);
      clause = " AND company_id = $2";
    }
    const { rows } = await db.query(
      `SELECT COALESCE(SUM(valor_total),0) AS total, COUNT(id) AS count
       FROM tasks
       WHERE DATE(created_at) = $1 AND deleted_at IS NULL AND source = 'pdv'${clause}`,
      params,
    );
    return rows[0] || { total: 0, count: 0 };
  },
};

module.exports = PdvRepository;
