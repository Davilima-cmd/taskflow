const db = require("../../db");

// ?????????????????????????????????????????????????????????????????????????
// ??? M?DULO AUTOAUTOMANTIMENTO ? Totem / Kiosk / Link de pedido do cliente
// ?????????????????????????????????????????????????????????????????????????
const AutoAtendimentoRepository = {
  async firstCompany() {
    const { rows } = await db.query("SELECT * FROM companies WHERE deleted_at IS NULL ORDER BY id LIMIT 1");
    return rows[0] || null;
  },

  async settings(companyId) {
    const params = [];
    let sqlText = "SELECT [key], [value] FROM settings WHERE 1=1";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $1";
    }
    const { rows } = await db.query(sqlText, params);
    const out = {};
    rows.forEach((r) => {
      out[r.key] = r.value;
    });
    return out;
  },

  async publicCatalog(companyId) {
    const params = [];
    let sqlText =
      "SELECT id, name, description, price, category, image_url FROM products WHERE deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $1";
    } else {
      sqlText += " AND company_id IS NULL";
    }
    sqlText += " ORDER BY name ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async publicProductsByIds(ids, companyId) {
    const productIds = [...new Set(ids.map((id) => Number(id)).filter(Number.isInteger))];
    if (!productIds.length) return [];
    const params = [companyId];
    const placeholders = productIds.map((id) => {
      params.push(id);
      return `$${params.length}`;
    });
    const { rows } = await db.query(
      `SELECT id, name, price, company_id
       FROM products
       WHERE deleted_at IS NULL AND company_id = $1
         AND id IN (${placeholders.join(", ")})`,
      params,
    );
    return rows;
  },

  async findOrder(id, companyId) {
    const params = [id];
    let sqlText =
      "SELECT * FROM tasks WHERE id = $1 AND deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $2";
    }
    const { rows } = await db.query(sqlText, params);
    return rows[0] || null;
  },

  async createOrder(data) {
    const { rows } = await db.query(
      `INSERT INTO tasks (
        board_id, column_id, title, description, priority,
        position, company_id, cliente, sabor, tamanho,
        tipo_casca, qtd_casca, quantidade, valor_unitario,
        valor_total, status_pagamento, forma_pagamento, vendedor,
        customer_id, seller_id, source
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
      RETURNING *`,
      [
        data.board_id, data.column_id, data.title, data.description,
        data.priority, data.position, data.company_id, data.cliente,
        data.sabor, data.tamanho, data.tipo_casca, data.qtd_casca,
        data.quantidade, data.valor_unitario, data.valor_total,
        data.status_pagamento, data.forma_pagamento, data.vendedor,
        data.customer_id, data.seller_id, data.source,
      ],
    );
    return rows[0];
  },

  async insertOrderItems(taskId, items, companyId) {
    const safe = Array.isArray(items) ? items : [];
    for (const item of safe) {
      const qty = Math.max(parseInt(item.quantity || "1", 10), 1);
      const price = parseFloat(item.price || 0) || 0;
      await db.query(
        `INSERT INTO order_items (task_id, product_id, product_name, quantity, price, subtotal, company_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [
          taskId,
          item.product_id || null,
          String(item.product_name || item.name || "Producto").trim(),
          qty,
          price,
          Math.round(qty * price * 100) / 100,
          companyId,
        ],
      );
    }
  },

  // Cliente por id (acompanhamento público — passo 8): o pedido já traz
  // o customer_id; o telefone só é comparado em dígitos no service.
  async findCustomerById(id, companyId) {
    if (!id) return null;
    const params = [id];
    let sqlText =
      "SELECT * FROM customers WHERE id = $1 AND deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $2";
    }
    const { rows } = await db.query(sqlText, params);
    return rows[0] || null;
  },

  async existingCustomer(phone, companyId) {
    if (!phone) return null;
    const params = [`%${phone}%`];
    let sqlText =
      "SELECT * FROM customers WHERE phone LIKE $1 AND deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $2";
    }
    const { rows } = await db.query(sqlText, params);
    return rows[0] || null;
  },

  async createCustomer(data) {
    const { rows } = await db.query(
      `INSERT INTO customers (name, phone, email, notes, company_id)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [
        String(data.name || "").trim(),
        data.phone || "",
        data.email || "",
        data.notes || "",
        data.company_id,
      ],
    );
    return rows[0];
  },

  async firstColumn(boardId, companyId) {
    const params = [boardId];
    let sqlText =
      "SELECT * FROM [columns] WHERE board_id = $1";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $2";
    }
    sqlText += " ORDER BY position LIMIT 1";
    const { rows } = await db.query(sqlText, params);
    return rows[0] || null;
  },

  async listSelfOrders(companyId, status = null) {
    const params = [];
    let sqlText = `SELECT t.*, c.name AS customer_name
      FROM tasks t
      LEFT JOIN customers c ON c.id = t.customer_id
      WHERE t.source = 'autoatendimento' AND t.deleted_at IS NULL`;
    if (companyId) {
      params.push(companyId);
      sqlText += " AND t.company_id = $1";
    }
    if (status) {
      params.push(status);
      sqlText += ` AND LOWER(t.status_pagamento) = LOWER($${params.length})`;
    }
    sqlText += " ORDER BY t.created_at DESC LIMIT 200";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async receiptsForOrder(orderId) {
    const { rows } = await db.query(
      "SELECT * FROM payment_receipts WHERE order_id = $1 ORDER BY created_at DESC",
      [orderId],
    );
    return rows;
  },

  // Itens do pedido (acompanhamento público — passo 8).
  async itemsForOrder(orderId) {
    const { rows } = await db.query(
      `SELECT id, product_id, product_name, quantity, price, subtotal
       FROM order_items WHERE task_id = $1 ORDER BY id`,
      [orderId],
    );
    return rows;
  },

  // Último doc. saída do pedido (acompanhamento público — passo 8).
  // A tabela `documentos_saida` existe desde a migration 005 (passo 2).
  async documentoSaidaForPedido(pedidoId, companyId) {
    const { rows } = await db.query(
      `SELECT id, status, valor_total, created_at
       FROM documentos_saida
       WHERE pedido_id = $1 AND company_id = $2
       ORDER BY created_at DESC LIMIT 1`,
      [pedidoId, companyId],
    );
    return rows[0] || null;
  },

  async findPublicOrder(orderId, companyId) {
    const { rows } = await db.query(
      `SELECT id, company_id, source
       FROM tasks
       WHERE id = $1 AND company_id = $2
         AND source = 'autoatendimento' AND deleted_at IS NULL`,
      [orderId, companyId],
    );
    return rows[0] || null;
  },

  async createReceipt(data) {
    const { rows } = await db.query(
      `INSERT INTO payment_receipts (order_id, customer_name, image_url, status, company_id)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [
        data.order_id,
        data.customer_name,
        data.image_url,
        data.status || "PENDENTE",
        data.company_id,
      ],
    );
    return rows[0];
  },

  async updateReceipt(id, data) {
    const sets = [];
    const params = [];
    ["status", "validated_by", "validated_at"].forEach((field) => {
      if (data[field] !== undefined) {
        params.push(data[field]);
        sets.push(`${field} = $${params.length}`);
      }
    });
    if (!sets.length) return { id: parseInt(id, 10) };
    params.push(id);
    const { rows } = await db.query(
      `UPDATE payment_receipts SET ${sets.join(", ")}, updated_at = GETDATE() WHERE id = $${params.length} RETURNING *`,
      params,
    );
    return rows[0] || { id: parseInt(id, 10) };
  },

  async summary(companyId) {
    const params = [];
    let where = "source = 'autoatendimento' AND deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      where += " AND company_id = $1";
    }
    const { rows } = await db.query(
      `SELECT COUNT(id) AS total,
              COALESCE(SUM(CASE WHEN LOWER(status_pagamento) LIKE '%pago%' THEN 1 ELSE 0 END), 0) AS paid,
              COALESCE(SUM(CASE WHEN LOWER(status_pagamento) LIKE '%pendente%' THEN 1 ELSE 0 END), 0) AS pending
       FROM tasks WHERE ${where}`,
      params,
    );
    const receiptRes = await db.query(
      `SELECT status, COUNT(id) AS total FROM payment_receipts GROUP BY status`,
    );
    return {
      ...(rows[0] || { total: 0, paid: 0, pending: 0 }),
      receipts: receiptRes.rows,
    };
  },
};

module.exports = AutoAtendimentoRepository;

AutoAtendimentoRepository.firstCompanyBoard = async function (companyId) {
  const params = [];
  let sqlText = "SELECT * FROM boards WHERE 1=1";
  if (companyId) {
    params.push(companyId);
    sqlText += " AND company_id = $1";
  }
  sqlText += " ORDER BY id LIMIT 1";
  const { rows } = await db.query(sqlText, params);
  return rows[0] || null;
};

AutoAtendimentoRepository.updateOrderPayment = async function (id, data) {
  const sets = [];
  const params = [];
  ["status_pagamento", "paid_at"].forEach((field) => {
    if (data[field] !== undefined) {
      params.push(data[field]);
      sets.push(`${field} = $${params.length}`);
    }
  });
  if (!sets.length) {
    return AutoAtendimentoRepository.findOrder(id, data.company_id);
  }
  params.push(id);
  let sqlText = `UPDATE tasks SET ${sets.join(", ")}, updated_at = GETDATE() WHERE id = $${params.length}`;
  if (data.company_id) {
    params.push(data.company_id);
    sqlText += ` AND company_id = $${params.length}`;
  }
  await db.query(sqlText, params);
  return AutoAtendimentoRepository.findOrder(id, data.company_id);
};
