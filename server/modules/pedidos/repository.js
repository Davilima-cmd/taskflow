const db = require("../../db");
const { requireCompanyId } = require("../../utils/tenant");

// ?????????????????????????????????????????????????????????????????????????
// ?? M?DULO PEDIDOS ? Capa de Acceso a Datos (Repositorio)
// ?????????????????????????????????????????????????????????????????????????
const PedidosRepository = {
  // Trello boord
  async boardFor(companyId) {
    const params = [];
    let sqlText = "SELECT * FROM boards WHERE 1=1";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $1";
    }
    sqlText += " ORDER BY id LIMIT 1";
    const { rows } = await db.query(sqlText, params);
    return rows[0] || null;
  },

  async columnsFor(boardId, companyId) {
    const params = [boardId];
    let sqlText = "SELECT * FROM [columns] WHERE board_id = $1";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $2";
    }
    sqlText += " ORDER BY position ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async tasksFor(boardId, companyId) {
    const params = [boardId];
    let sqlText = `
      SELECT t.*, u.name AS assignee_name, s.name AS seller_name, c.name AS customer_name
      FROM tasks t
      LEFT JOIN users u ON u.id = t.assignee_id
      LEFT JOIN sellers s ON s.id = t.seller_id
      LEFT JOIN customers c ON c.id = t.customer_id
      WHERE t.board_id = $1 AND t.deleted_at IS NULL
    `;
    if (companyId) {
      params.push(companyId);
      sqlText += " AND t.company_id = $2";
    }
    sqlText += " ORDER BY t.position ASC, t.id DESC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async findTask(id, companyId) {
    const scope = requireCompanyId(companyId, "consultar tarefa");
    const { rows } = await db.query(
      `
      SELECT t.*, u.name AS assignee_name, s.name AS seller_name, c.name AS customer_name
      FROM tasks t
      LEFT JOIN users u ON u.id = t.assignee_id
      LEFT JOIN sellers s ON s.id = t.seller_id
      LEFT JOIN customers c ON c.id = t.customer_id
      WHERE t.id = $1 AND t.deleted_at IS NULL AND t.company_id = $2
    `,
      [id, scope],
    );
    return rows[0] || null;
  },

  async createTask(data) {
    const { rows } = await db.query(
      `INSERT INTO tasks (
        board_id, column_id, title, description, priority, due_date,
        assignee_id, position, company_id, product_id, cliente, sabor,
        tamanho, tipo_casca, qtd_casca, quantidade, valor_unitario,
        valor_total, status_pagamento, forma_pagamento, vendedor,
        customer_id, seller_id, source, aguardando_estoque
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25)
      RETURNING *`,
      [
        data.board_id,
        data.column_id,
        data.title,
        data.description,
        data.priority,
        data.due_date,
        data.assignee_id,
        data.position,
        data.company_id,
        data.product_id,
        data.cliente,
        data.sabor,
        data.tamanho,
        data.tipo_casca,
        data.qtd_casca,
        data.quantidade,
        data.valor_unitario,
        data.valor_total,
        data.status_pagamento,
        data.forma_pagamento,
        data.vendedor,
        data.customer_id,
        data.seller_id,
        data.source,
        data.aguardando_estoque ? 1 : 0,
      ],
    );
    return rows[0];
  },

  async updateTask(id, companyId, data) {
    const scope = requireCompanyId(companyId, "atualizar tarefa");
    const sets = [];
    const params = [];
    const fields = [
      "column_id",
      "title",
      "description",
      "priority",
      "due_date",
      "assignee_id",
      "cliente",
      "sabor",
      "tamanho",
      "tipo_casca",
      "qtd_casca",
      "quantidade",
      "valor_unitario",
      "valor_total",
      "status_pagamento",
      "forma_pagamento",
      "vendedor",
      "customer_id",
      "seller_id",
      "source",
      "paid_at",
      "product_id",
    ];
    fields.forEach((field) => {
      if (data[field] !== undefined) {
        params.push(data[field]);
        sets.push(`${field} = $${params.length}`);
      }
    });
    if (!sets.length) return this.findTask(id, scope);
    params.push(id, scope);
    let sqlText = `UPDATE tasks SET ${sets.join(", ")}, updated_at = GETDATE() WHERE id = $${params.length - 1} AND company_id = $${params.length}`;
    await db.query(sqlText, params);
    return this.findTask(id, scope);
  },

  async deleteTask(id, companyId) {
    const scope = requireCompanyId(companyId, "remover tarefa");
    const { rowCount } = await db.query(
      "UPDATE tasks SET deleted_at = GETDATE() WHERE id = $1 AND deleted_at IS NULL AND company_id = $2",
      [id, scope],
    );
    return rowCount > 0;
  },

  async moveTask(id, columnId, companyId) {
    const scope = requireCompanyId(companyId, "mover tarefa");
    await db.query(
      "UPDATE tasks SET column_id = $1, updated_at = GETDATE() WHERE id = $2 AND company_id = $3",
      [columnId, id, scope],
    );
  },

  /** Pedidos com a flag aguardando estoque ligada, na ordem de criação. */
  async listAguardandoEstoque(companyId) {
    const scope = requireCompanyId(companyId, "listar pedidos aguardando estoque");
    const { rows } = await db.query(
      `SELECT t.* FROM tasks t
        WHERE t.deleted_at IS NULL AND t.company_id = $1 AND t.aguardando_estoque = 1
        ORDER BY t.created_at ASC, t.id ASC`,
      [scope],
    );
    return rows;
  },

  /**
   * Quantidade reservada por (produto, depósito) para um pedido, lida do
   * livro de movimentos (origem_tipo 'pedido'): reserva soma, cancelamento
   * subtrai. É a fonte para completar a reserva e para revertê-la.
   */
  async reservasPorPedido(taskId, companyId) {
    const scope = requireCompanyId(companyId, "consultar reservas do pedido");
    const { rows } = await db.query(
      `SELECT product_id, armazem_id,
              COALESCE(SUM(CASE WHEN tipo = 'reserva' THEN quantidade WHEN tipo = 'cancelamento' THEN -quantidade ELSE 0 END), 0) AS reservado
         FROM movimentos_estoque
        WHERE company_id = $1 AND origem_tipo = 'pedido' AND origem_id = $2
          AND tipo IN ('reserva', 'cancelamento')
        GROUP BY product_id, armazem_id`,
      [scope, taskId],
    );
    return rows;
  },

  /** Liga/desliga a flag aguardando estoque de um pedido. */
  async setAguardandoEstoque(taskId, companyId, aguardando) {
    const scope = requireCompanyId(companyId, "atualizar flag aguardando estoque");
    const { rowCount } = await db.query(
      "UPDATE tasks SET aguardando_estoque = $1, updated_at = GETDATE() WHERE id = $2 AND company_id = $3 AND deleted_at IS NULL",
      [aguardando ? 1 : 0, taskId, scope],
    );
    return rowCount > 0;
  },

  async listAll(companyId, { limit = 500, status = null, search = null } = {}) {
    const scope = requireCompanyId(companyId, "listar pedidos");
    const params = [scope];
    let sqlText = `
      SELECT t.*, u.name AS assignee_name, s.name AS seller_name, c.name AS customer_name, col.name AS column_name
      FROM tasks t
      LEFT JOIN users u ON u.id = t.assignee_id
      LEFT JOIN sellers s ON s.id = t.seller_id
      LEFT JOIN customers c ON c.id = t.customer_id
      LEFT JOIN [columns] col ON col.id = t.column_id
      WHERE t.deleted_at IS NULL AND t.company_id = $1
    `;
    if (status) {
      params.push(`%${status}%`);
      sqlText += ` AND (LOWER(t.status_pagamento) LIKE LOWER($${params.length}) OR LOWER(col.name) LIKE LOWER($${params.length}))`;
    }
    if (search) {
      params.push(`%${search}%`);
      sqlText += ` AND (t.title LIKE $${params.length} OR t.cliente LIKE $${params.length})`;
    }
    sqlText += ` ORDER BY t.created_at DESC LIMIT ${Math.min(Math.max(parseInt(limit, 10) || 500, 1), 2000)}`;
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  /**
   * Resumo de pedidos por status de pagamento, lido do banco.
   * (Reconciliação: o `summary` do service montava o resumo a partir
   * dos `filters` da requisição — devolvia o que o chamador mandava.)
   * pagos: status_pagamento contém "pago"; atrasados: não pagos, não
   * cancelados, com vencimento passado; pendentes: o restante.
   */
  async summary(companyId) {
    const scope = requireCompanyId(companyId, "resumir pedidos");
    const { rows } = await db.query(
      `SELECT
        COUNT(*) AS total,
        COALESCE(SUM(CASE WHEN LOWER(COALESCE(status_pagamento, '')) LIKE '%pago%' THEN 1 ELSE 0 END), 0) AS pagos,
        COALESCE(SUM(CASE WHEN LOWER(COALESCE(status_pagamento, '')) NOT LIKE '%pago%' AND LOWER(COALESCE(status_pagamento, '')) NOT LIKE '%cancel%' AND (due_date IS NULL OR due_date >= CAST(GETDATE() AS DATE)) THEN 1 ELSE 0 END), 0) AS pendentes,
        COALESCE(SUM(CASE WHEN LOWER(COALESCE(status_pagamento, '')) NOT LIKE '%pago%' AND LOWER(COALESCE(status_pagamento, '')) NOT LIKE '%cancel%' AND due_date IS NOT NULL AND due_date < CAST(GETDATE() AS DATE) THEN 1 ELSE 0 END), 0) AS atrasados
      FROM tasks
      WHERE deleted_at IS NULL AND company_id = $1`,
      [scope],
    );
    const s = rows[0] || {};
    return {
      total: parseInt(s.total || 0, 10),
      pagos: parseInt(s.pagos || 0, 10),
      pendentes: parseInt(s.pendentes || 0, 10),
      atrasados: parseInt(s.atrasados || 0, 10),
    };
  },

  async itemsForTask(taskId, companyId = null) {
    const scope = requireCompanyId(companyId, "consultar itens do pedido");
    const params = [taskId, scope];
    const { rows } = await db.query(
      `SELECT oi.* FROM order_items oi
       INNER JOIN tasks t ON t.id = oi.task_id
       WHERE oi.task_id = $1 AND t.company_id = $2
       ORDER BY oi.id ASC`,
      params,
    );
    return rows;
  },

  async insertOrderItems(taskId, items, companyId) {
    const scope = requireCompanyId(companyId, "inserir itens do pedido");
    const safeItems = Array.isArray(items) ? items : [];
    for (const item of safeItems) {
      const qty = Math.max(parseInt(item.quantity || "1", 10), 1);
      const price = parseFloat(item.price || 0) || 0;
      await db.query(
        `INSERT INTO order_items (task_id, product_id, product_name, quantity, price, subtotal, company_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [
          taskId,
          item.product_id || null,
          String(item.product_name || item.name || "Gen?rico").trim(),
          qty,
          price,
          Math.round(qty * price * 100) / 100,
          scope,
        ],
      );
    }
  },

  async replaceOrderItems(taskId, items, companyId) {
    const scope = requireCompanyId(companyId, "substituir itens do pedido");
    await db.query("DELETE FROM order_items WHERE task_id = $1", [taskId]);
    await this.insertOrderItems(taskId, items, scope);
  },

  async deleteOrderItems(taskId) {
    await db.query("DELETE FROM order_items WHERE task_id = $1", [taskId]);
  },

  async createActivity(taskId, userId, actionText) {
    await db.query(
      `INSERT INTO task_activities (task_id, user_id, action_text) VALUES ($1, $2, $3)`,
      [taskId, userId, actionText],
    );
  },

  async activitiesForTask(taskId, companyId = null) {
    const scope = requireCompanyId(companyId, "consultar atividades do pedido");
    const params = [taskId, scope];
    const { rows } = await db.query(
      `
      SELECT ta.*, u.name AS user_name, u.color AS user_color
      FROM task_activities ta
      LEFT JOIN users u ON u.id = ta.user_id
      LEFT JOIN tasks t ON t.id = ta.task_id
      WHERE ta.task_id = $1 AND t.company_id = $2
      ORDER BY ta.created_at DESC
    `,
      params,
    );
    return rows;
  },

  async findSubtask(subtaskId, companyId = null) {
    const scope = requireCompanyId(companyId, "consultar subtarefa");
    const params = [subtaskId, scope];
    const { rows } = await db.query(
      `
      SELECT s.*, t.company_id AS task_company_id
      FROM subtasks s
      INNER JOIN tasks t ON t.id = s.task_id
      WHERE s.id = $1 AND t.deleted_at IS NULL AND t.company_id = $2
    `,
      params,
    );
    return rows[0] || null;
  },

  async createSubtask(taskId, title, position, companyId = null) {
    const scope = requireCompanyId(companyId, "criar subtarefa");
    const task = await this.findTask(taskId, scope);
    if (!task) {
      throw Object.assign(new Error("Subtarefa não encontrada."), {
        statusCode: 404,
      });
    }
    const { rows } = await db.query(
      `INSERT INTO subtasks (task_id, title, position) VALUES ($1, $2, $3) RETURNING *`,
      [taskId, title, position],
    );
    return rows[0];
  },

  async toggleSubtask(subtaskId, isCompleted, companyId = null) {
    const scope = requireCompanyId(companyId, "alternar subtarefa");
    const params = [isCompleted ? 1 : 0, subtaskId, scope];
    const { rows } = await db.query(
      `UPDATE subtasks SET is_completed = $1 WHERE id = $2
       AND task_id IN (SELECT id FROM tasks WHERE deleted_at IS NULL AND company_id = $3)
       RETURNING *`,
      params,
    );
    return rows[0] || null;
  },

  async deleteSubtask(subtaskId, companyId = null) {
    const scope = requireCompanyId(companyId, "remover subtarefa");
    const params = [subtaskId, scope];
    const { rowCount } = await db.query(
      `DELETE FROM subtasks WHERE id = $1
       AND task_id IN (SELECT id FROM tasks WHERE deleted_at IS NULL AND company_id = $2)`,
      params,
    );
    return rowCount > 0;
  },

  async listProducts(companyId) {
    const scope = requireCompanyId(companyId, "listar produtos");
    const { rows } = await db.query(
      "SELECT * FROM products WHERE deleted_at IS NULL AND company_id = $1 ORDER BY name ASC",
      [scope],
    );
    return rows;
  },
};

module.exports = PedidosRepository;

PedidosRepository.maxPosition = async function (boardId) {
  const { rows } = await db.query(
    "SELECT COALESCE(MAX(position), 0) AS m FROM tasks WHERE board_id = $1",
    [boardId],
  );
  return parseInt(rows[0].m || 0, 10);
};

PedidosRepository.maxSubtaskPosition = async function (taskId) {
  const { rows } = await db.query(
    "SELECT COALESCE(MAX(position), 0) AS m FROM subtasks WHERE task_id = $1",
    [taskId],
  );
  return parseInt(rows[0].m || 0, 10);
};

PedidosRepository.subtasksForTask = async function (taskId) {
  const { rows } = await db.query(
    "SELECT * FROM subtasks WHERE task_id = $1 ORDER BY position ASC",
    [taskId],
  );
  return rows;
};
