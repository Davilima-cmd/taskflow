const db = require("../../db");

// ?????????????????????????????????????????????????????????????????????????
// ?? M?DULO CHAT ? Comunica??o interna (hist?rico + WebSockets)
// OPERACAO DE LOJA (Passo 9): modulo isolado - comunicacao interna fora
// da ideia original (producao + entrega + autoatendimento). Decisao
// pendente para o Davi: manter isolado ou remover (ver
// docs/operacao-de-loja.md).
// ?????????????????????????????????????????????????????????????????????????
const ChatRepository = {
  async history(channel, limit = 200, companyId = null) {
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 200, 1), 500);
    const params = [channel || "geral"];
    let sqlText = `SELECT TOP ${safeLimit} m.*, u.name AS user_name, u.color AS user_color
       FROM messages m
       LEFT JOIN users u ON u.id = m.user_id
       WHERE m.channel = $1`;
    // Multi-tenant: histórico restrito aos usuários da mesma empresa
    if (companyId) {
      params.push(companyId);
      sqlText += ` AND (m.company_id = $${params.length} OR (m.company_id IS NULL AND u.company_id = $${params.length}))`;
    }
    sqlText += " ORDER BY m.created_at DESC";
    const { rows } = await db.query(sqlText, params);
    return rows.reverse();
  },

  async insert(channel, userId, content, companyId = null) {
    const { rows } = await db.query(
      `INSERT INTO messages (channel, user_id, company_id, content)
       OUTPUT INSERTED.id
       VALUES ($1, $2, $3, $4)`,
      [channel || "geral", userId, companyId, content || ""],
    );
    return rows[0]?.id || null;
  },

  async deleteMessage(id, userId, companyId = null) {
    const params = [id, userId];
    let sqlText = "DELETE FROM messages WHERE id = $1 AND user_id = $2";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $3";
    }
    const { rowCount } = await db.query(
      sqlText,
      params,
    );
    return rowCount > 0;
  },
};

module.exports = ChatRepository;
