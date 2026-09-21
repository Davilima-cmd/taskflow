const db = require("../../db");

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
    const params = [id];
    let sqlText = `
      SELECT t.*, u.name AS assignee_name, s.name AS seller_name, c.name AS customer_name
      FROM tasks t
      LEFT JOIN users u ON u.id = t.assignee_id
      LEFT JOIN sellers s ON s.id = t.seller_id
      LEFT JOIN customers c ON c.id = t.customer_id
      WHERE t.id = $1 AND t.deleted_at IS NULL
    `;
    if (companyId) {
      params.push(companyId);
      sqlText += " AND t.company_id = $2";
    }
    const { rows } = await db.query(sqlText, params);
    return rows[0] || null;
  },

  async createTask(data) {
    const { rows } = await db.query(
      `INSERT INTO tasks (
        board_id, column_id, title, description, priority, due_date,
        assignee_id, position, company_id, product_id, cliente, sabor,
        tamanho, tipo_casca, qtd_casca, quantidade, valor_unitario,
        valor_total, status_pagamento, forma_pagamento, vendedor,
        customer_id, seller_id, source
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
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
      ],
    );
    return rows[0];
  },

  async updateTask(id, data) {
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
    if (!sets.length) return this.findTask(id, data.company_id);
    params.push(id);
    let sqlText = `UPDATE tasks SET ${sets.join(", ")}, updated_at = GETDATE() WHERE id = $${params.length}`;
    if (data.company_id) {
      params.push(data.company_id);
      sqlText += ` AND company_id = $${params.length}`;
    }
    await db.query(sqlText, params);
    return this.findTask(id, data.company_id);
  },

  async deleteTask(id, companyId) {
    const params = [id];
    let sqlText =
      "UPDATE tasks SET deleted_at = GETDATE() WHERE id = $1 AND deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $2";
    }
    const { rowCount } = await db.query(sqlText, params);
    return rowCount > 0;
  },

  async moveTask(id, columnId, companyId) {
    const params = [columnId, id];
    let sqlText =
      "UPDATE tasks SET column_id = $1, updated_at = GETDATE() WHERE id = $2";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $3";
    }
    await db.query(sqlText, params);
  },

  async listAll(companyId, { limit = 500, status = null, search = null } = {}) {
    const params = [];
    let sqlText = `
      SELECT t.*, u.name AS assignee_name, s.name AS seller_name, c.name AS customer_name, col.name AS column_name
      FROM tasks t
      LEFT JOIN users u ON u.id = t.assignee_id
      LEFT JOIN sellers s ON s.id = t.seller_id
      LEFT JOIN customers c ON c.id = t.customer_id
      LEFT JOIN [columns] col ON col.id = t.column_id
      WHERE t.deleted_at IS NULL
    `;
    if (companyId) {
      params.push(companyId);
      sqlText += ` AND t.company_id = $${params.length}`;
    }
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

  async itemsForTask(taskId, companyId = null) {
    const params = [taskId];
    let sqlText = "SELECT oi.* FROM order_items oi";
    if (companyId) {
      sqlText += " INNER JOIN tasks t ON t.id = oi.task_id";
    }
    sqlText += " WHERE oi.task_id = $1";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND t.company_id = $2";
    }
    sqlText += " ORDER BY oi.id ASC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async insertOrderItems(taskId, items, companyId) {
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
          companyId,
        ],
      );
    }
  },

  async replaceOrderItems(taskId, items, companyId) {
    await db.query("DELETE FROM order_items WHERE task_id = $1", [taskId]);
    await this.insertOrderItems(taskId, items, companyId);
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
    const params = [taskId];
    let sqlText = `
      SELECT ta.*, u.name AS user_name, u.color AS user_color
      FROM task_activities ta
      LEFT JOIN users u ON u.id = ta.user_id
      LEFT JOIN tasks t ON t.id = ta.task_id
      WHERE ta.task_id = $1
    `;
    if (companyId) {
      params.push(companyId);
      sqlText += " AND t.company_id = $2";
    }
    sqlText += " ORDER BY ta.created_at DESC";
    const { rows } = await db.query(sqlText, params);
    return rows;
  },

  async findSubtask(subtaskId, companyId = null) {
    const params = [subtaskId];
    let sqlText = `
      SELECT s.*, t.company_id AS task_company_id
      FROM subtasks s
      INNER JOIN tasks t ON t.id = s.task_id
      WHERE s.id = $1 AND t.deleted_at IS NULL
    `;
    if (companyId) {
      params.push(companyId);
      sqlText += " AND t.company_id = $2";
    }
    const { rows } = await db.query(sqlText, params);
    return rows[0] || null;
  },

  async createSubtask(taskId, title, position, companyId = null) {
    const task = await this.findTask(taskId, companyId);
    if (companyId && !task) {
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
    const params = [isCompleted ? 1 : 0, subtaskId];
    let sqlText = "UPDATE subtasks SET is_completed = $1 WHERE id = $2";
    if (companyId) {
      sqlText +=
        " AND task_id IN (SELECT id FROM tasks WHERE deleted_at IS NULL AND company_id = $3)";
      params.push(companyId);
    }
    sqlText += " RETURNING *";
    const { rows } = await db.query(sqlText, params);
    return rows[0] || null;
  },

  async deleteSubtask(subtaskId, companyId = null) {
    const params = [subtaskId];
    let sqlText = "DELETE FROM subtasks WHERE id = $1";
    if (companyId) {
      sqlText +=
        " AND task_id IN (SELECT id FROM tasks WHERE deleted_at IS NULL AND company_id = $2)";
      params.push(companyId);
    }
    const { rowCount } = await db.query(sqlText, params);
    return rowCount > 0;
  },

  async listProducts(companyId) {
    const params = [];
    let sqlText = "SELECT * FROM products WHERE deleted_at IS NULL";
    if (companyId) {
      params.push(companyId);
      sqlText += " AND company_id = $1";
    }
    sqlText += " ORDER BY name ASC";
    const { rows } = await db.query(sqlText, params);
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
