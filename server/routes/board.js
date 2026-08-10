const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/requireAuth');

const router = express.Router();
router.use(requireAuth);

/* ==========================================
   🛠️ FUNÇÕES AUXILIARES DE TRATAMENTO
   ========================================== */

// Helper para obter o ID do usuário
function getUserId(req) {
  return req.user?.id || req.session?.user?.id || null;
}

// Helper para obter o Tenant (company_id) do Usuário Logado
function getCompanyId(req) {
  return req.user?.company_id || null;
}

// Transforma "50,00", 50.00 ou null em um número decimal válido
function parseMoney(val) {
  if (val === undefined || val === null || val === '') return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const cleaned = String(val).replace(/\./g, '').replace(',', '.').replace(/[^0-9.-]/g, '');
  const parsed = parseFloat(cleaned);
  return isNaN(parsed) ? 0 : parsed;
}

/* ==========================================
   📦 FUNÇÃO DE BAIXA AUTOMÁTICA DE ESTOQUE
   ========================================== */
async function deductStockForProduct(productId, quantity = 1, companyId = null) {
  try {
    let recipeQuery = `
      SELECT ingredient_id, quantity 
      FROM product_ingredients 
      WHERE product_id = $1
    `;
    const params = [productId];

    if (companyId) {
      recipeQuery += ` AND company_id = $2`;
      params.push(companyId);
    }

    const recipeRes = await db.query(recipeQuery, params);

    for (const item of recipeRes.rows) {
      const totalDeduction = Number(item.quantity) * Number(quantity);
      
      let updateStockQuery = `
        UPDATE ingredients 
        SET stock_quantity = GREATEST(0, stock_quantity - $1) 
        WHERE id = $2
      `;
      const stockParams = [totalDeduction, item.ingredient_id];

      if (companyId) {
        updateStockQuery += ` AND company_id = $3`;
        stockParams.push(companyId);
      }

      await db.query(updateStockQuery, stockParams);
    }
  } catch (err) {
    console.error(`❌ Erro ao abater estoque para o produto ID ${productId}:`, err);
  }
}

/* ==========================================
   💰 FUNÇÃO DE INTEGRAÇÃO COM FINANCEIRO
   ========================================== */
async function syncFinancialReceivable(taskId, cliente, valorTotal, statusPagamento, formaPagamento, companyId = null) {
  const amount = parseMoney(valorTotal);
  if (amount <= 0) return;

  try {
    const isPaid = (statusPagamento || '').toLowerCase().includes('pago') || 
                   (statusPagamento || '').toLowerCase().includes('conclu') ||
                   (statusPagamento || '').toLowerCase().includes('entregue');
    
    const financialStatus = isPaid ? 'PAGO' : 'PENDENTE';
    const description = `Pedido #${taskId} - ${cliente || 'Cliente Balcão'}`;

    let checkQuery = `SELECT id FROM financial_records WHERE task_id = $1`;
    const checkParams = [taskId];

    if (companyId) {
      checkQuery += ` AND company_id = $2`;
      checkParams.push(companyId);
    }

    checkQuery += ` LIMIT 1`;
    const checkRes = await db.query(checkQuery, checkParams).catch(() => ({ rows: [] }));

    if (checkRes.rows && checkRes.rows.length > 0) {
      let updateFin = `
        UPDATE financial_records 
        SET amount = $1, status = $2, description = $3, payment_method = $4, updated_at = NOW()
        WHERE task_id = $5
      `;
      const updateParams = [amount, financialStatus, description, formaPagamento || 'PIX', taskId];

      if (companyId) {
        updateFin += ` AND company_id = $6`;
        updateParams.push(companyId);
      }

      await db.query(updateFin, updateParams);
    } else {
      const insertFin = `
        INSERT INTO financial_records (type, description, amount, status, payment_method, task_id, due_date, company_id)
        VALUES ('RECEITA', $1, $2, $3, $4, $5, NOW(), $6)
      `;
      await db.query(insertFin, [description, amount, financialStatus, formaPagamento || 'PIX', taskId, companyId]);
    }
  } catch (err) {
    console.warn('⚠️ Não foi possível sincronizar o Contas a Receber:', err.message);
  }
}

/* ==========================================
   📦 ROTAS DE GERENCIAMENTO DE PRODUTOS
   ========================================== */

// 1. LISTAR PRODUTOS
router.get('/products', async (req, res) => {
  try {
    const companyId = getCompanyId(req);
    let queryText = 'SELECT * FROM products WHERE deleted_at IS NULL';
    const params = [];

    if (companyId) {
      queryText += ' AND company_id = $1';
      params.push(companyId);
    }

    queryText += ' ORDER BY created_at DESC';

    const result = await db.query(queryText, params);
    return res.json(result.rows || []);
  } catch (err) {
    console.error('❌ Erro ao buscar produtos:', err);
    return res.status(500).json({ error: 'Erro ao buscar produtos.' });
  }
});

// 2. CADASTRAR PRODUTO
router.post('/products', async (req, res) => {
  const { name, description, price, cascas, image_url } = req.body;
  const companyId = getCompanyId(req);

  if (!name || price === undefined) {
    return res.status(400).json({ error: 'Nome e preço são obrigatórios.' });
  }

  try {
    const query = `
      INSERT INTO products (name, description, price, cascas, image_url, company_id)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `;
    const values = [
      name.trim(), 
      description || '', 
      parseMoney(price), 
      parseInt(cascas) || 1, 
      image_url || null,
      companyId
    ];
    const result = await db.query(query, values);

    return res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('❌ Erro ao cadastrar produto:', err);
    return res.status(500).json({ error: 'Erro ao cadastrar produto.' });
  }
});

// 3. EDITAR PRODUTO
router.put('/products/:id', async (req, res) => {
  const { name, description, price, cascas, image_url } = req.body;
  const { id } = req.params;
  const companyId = getCompanyId(req);

  try {
    let checkQuery = 'SELECT * FROM products WHERE id = $1 AND deleted_at IS NULL';
    const params = [id];

    if (companyId) {
      checkQuery += ' AND company_id = $2';
      params.push(companyId);
    }

    const checkProduct = await db.query(checkQuery, params);
    if (checkProduct.rows.length === 0) {
      return res.status(404).json({ error: 'Produto não encontrado.' });
    }

    const currentProduct = checkProduct.rows[0];

    const query = `
      UPDATE products
      SET name = $1, description = $2, price = $3, cascas = $4, image_url = $5, updated_at = NOW()
      WHERE id = $6 ${companyId ? 'AND company_id = $7' : ''}
      RETURNING *
    `;
    const values = [
      name !== undefined ? name : currentProduct.name,
      description !== undefined ? description : currentProduct.description,
      price !== undefined ? parseMoney(price) : currentProduct.price,
      cascas !== undefined ? parseInt(cascas) : currentProduct.cascas,
      image_url !== undefined ? image_url : currentProduct.image_url,
      id
    ];

    if (companyId) values.push(companyId);

    const result = await db.query(query, values);
    return res.json(result.rows[0]);
  } catch (err) {
    console.error('❌ Erro ao atualizar produto:', err);
    return res.status(500).json({ error: 'Erro ao atualizar produto.' });
  }
});

// 4. EXCLUIR PRODUTO (Soft Delete)
router.delete('/products/:id', async (req, res) => {
  const { id } = req.params;
  const companyId = getCompanyId(req);

  try {
    await db.query('DELETE FROM product_ingredients WHERE product_id = $1', [id]);
    await db.query('UPDATE tasks SET product_id = NULL WHERE product_id = $1', [id]);

    let deleteQuery = 'UPDATE products SET deleted_at = CURRENT_TIMESTAMP WHERE id = $1';
    const params = [id];

    if (companyId) {
      deleteQuery += ' AND company_id = $2';
      params.push(companyId);
    }

    deleteQuery += ' RETURNING id';

    const result = await db.query(deleteQuery, params);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Produto não encontrado.' });
    }

    return res.json({ ok: true, message: 'Produto removido com sucesso.' });
  } catch (err) {
    console.error('❌ Erro ao excluir produto:', err);
    return res.status(500).json({ error: 'Erro ao excluir produto.' });
  }
});

/* ==========================================
   📋 ROTAS DO QUADRO KANBAN & TAREFAS / PEDIDOS
   ========================================== */

// LISTAR QUADRO COMPLETO
router.get('/', async (req, res) => {
  try {
    const companyId = getCompanyId(req);

    let boardQuery = 'SELECT * FROM boards';
    const boardParams = [];

    if (companyId) {
      boardQuery += ' WHERE company_id = $1';
      boardParams.push(companyId);
    }

    boardQuery += ' ORDER BY id LIMIT 1';

    const boardResult = await db.query(boardQuery, boardParams);
    const board = boardResult.rows[0];
    
    if (!board) return res.json({ board: null, columns: [] });

    const columnsResult = await db.query('SELECT * FROM columns WHERE board_id = $1 ORDER BY position', [board.id]);
    const columns = columnsResult.rows;

    const tasksQuery = `
      SELECT tasks.*, users.name as assignee_name, users.color as assignee_color
      FROM tasks 
      LEFT JOIN users ON tasks.assignee_id = users.id
      WHERE tasks.board_id = $1 AND tasks.deleted_at IS NULL
      ORDER BY tasks.position
    `;
    const tasksResult = await db.query(tasksQuery, [board.id]);
    const tasks = tasksResult.rows || [];

    const subtasksResult = await db.query(`
      SELECT subtasks.* FROM subtasks 
      JOIN tasks ON subtasks.task_id = tasks.id 
      WHERE tasks.board_id = $1 AND tasks.deleted_at IS NULL
      ORDER BY subtasks.position ASC
    `, [board.id]).catch(() => ({ rows: [] }));
    
    const allSubtasks = subtasksResult.rows || [];

    const columnsWithTasks = columns.map((col) => {
      const colTasks = tasks.filter((t) => t.column_id === col.id).map(task => {
        const taskSubtasks = allSubtasks.filter(st => st.task_id === task.id);
        return {
          ...task,
          subtasks: taskSubtasks
        };
      });

      return {
        ...col,
        tasks: colTasks
      };
    });

    return res.json({ board, columns: columnsWithTasks });
  } catch (err) {
    console.error('❌ Erro ao buscar dados do Kanban:', err);
    return res.status(500).json({ error: 'Erro ao buscar quadro.' });
  }
});

// CRIAR TAREFA / PEDIDO
router.post('/tasks', async (req, res) => {
  const { 
    column_id, title, description, priority, due_date, assignee_id,
    cliente, sabor, tamanho, tipo_casca, qtd_casca, quantidade,
    valor_unitario, valor_total, status_pagamento, forma_pagamento, vendedor, product_id
  } = req.body;
  
  const companyId = getCompanyId(req);

  if (!title) return res.status(400).json({ error: 'O título do pedido é obrigatório.' });

  try {
    let targetColumnId = column_id;

    if (!targetColumnId) {
      let colQuery = 'SELECT id FROM columns';
      if (companyId) colQuery += ' WHERE company_id = $1';
      colQuery += ' ORDER BY position ASC LIMIT 1';

      const firstColResult = await db.query(colQuery, companyId ? [companyId] : []);
      if (firstColResult.rows.length === 0) {
        return res.status(400).json({ error: 'Nenhuma coluna encontrada no quadro.' });
      }
      targetColumnId = firstColResult.rows[0].id;
    }

    const colCheck = await db.query('SELECT board_id, name FROM columns WHERE id = $1', [targetColumnId]);
    if (colCheck.rows.length === 0) return res.status(404).json({ error: 'Coluna não encontrada.' });
    
    const board_id = colCheck.rows[0].board_id;
    const columnName = colCheck.rows[0].name;

    const posCheck = await db.query('SELECT COALESCE(MAX(position), -1) as m FROM tasks WHERE column_id = $1', [targetColumnId]);
    const maxPos = posCheck.rows[0].m;

    const parsedUnit = parseMoney(valor_unitario);
    const parsedQuantity = parseInt(quantidade) || 1;
    let parsedTotal = parseMoney(valor_total);

    if (parsedTotal === 0 && parsedUnit > 0) {
      parsedTotal = parsedUnit * parsedQuantity;
    }

    let newTaskId;

    try {
      const fullInsertQuery = `
        INSERT INTO tasks (
          board_id, column_id, title, description, priority, due_date, assignee_id, position,
          cliente, sabor, tamanho, tipo_casca, qtd_casca, quantidade,
          valor_unitario, valor_total, status_pagamento, forma_pagamento, vendedor, product_id, company_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
        RETURNING id
      `;

      const result = await db.query(fullInsertQuery, [
        board_id, targetColumnId, title, description || '', priority || 'normal', due_date || null, assignee_id || null, maxPos + 1,
        cliente || '', sabor || 'Outro', tamanho || '', tipo_casca || 'Preto', Number(qtd_casca) || 1, parsedQuantity,
        parsedUnit, parsedTotal, status_pagamento || 'Pendente', forma_pagamento || 'PIX', vendedor || '', product_id || null, companyId
      ]);
      newTaskId = result.rows[0].id;
    } catch (insertErr) {
      console.warn('⚠️ Erro ao inserir com colunas estendidas, usando fallback:', insertErr.message);
      
      const simpleInsertQuery = `
        INSERT INTO tasks (board_id, column_id, title, description, priority, due_date, assignee_id, position, company_id)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING id
      `;
      const fallbackResult = await db.query(simpleInsertQuery, [
        board_id, targetColumnId, title, description || '', priority || 'normal', due_date || null, assignee_id || null, maxPos + 1, companyId
      ]);
      newTaskId = fallbackResult.rows[0].id;
    }

    // Registra atividade no histórico se houver usuário autenticado
    const userId = getUserId(req);
    if (userId) {
      await db.query(
        'INSERT INTO task_activities (task_id, user_id, action_text) VALUES ($1, $2, $3)',
        [newTaskId, userId, `criou o pedido na coluna ${columnName}`]
      ).catch(() => {});
    }

    // 💸 Sincroniza automaticamente com o Contas a Receber
    await syncFinancialReceivable(newTaskId, cliente, parsedTotal, status_pagamento, forma_pagamento, companyId);

    return res.json({ id: newTaskId, valor_unitario: parsedUnit, valor_total: parsedTotal });
  } catch (err) {
    console.error('❌ Erro crítico ao criar tarefa:', err);
    return res.status(500).json({ error: `Erro ao criar pedido: ${err.message}` });
  }
});

// ATUALIZAR TAREFA E REGISTRAR MUDANÇAS
router.put('/tasks/:id', async (req, res) => {
  const { 
    title, description, priority, due_date, assignee_id,
    cliente, sabor, tamanho, tipo_casca, qtd_casca, quantidade,
    valor_unitario, valor_total, status_pagamento, forma_pagamento, vendedor, product_id
  } = req.body;

  const companyId = getCompanyId(req);

  try {
    let checkQuery = 'SELECT * FROM tasks WHERE id = $1 AND deleted_at IS NULL';
    const params = [req.params.id];

    if (companyId) {
      checkQuery += ' AND company_id = $2';
      params.push(companyId);
    }

    const taskCheck = await db.query(checkQuery, params);
    if (taskCheck.rows.length === 0) return res.status(404).json({ error: 'Tarefa não encontrada.' });
    const task = taskCheck.rows[0];

    const parsedUnit = valor_unitario !== undefined ? parseMoney(valor_unitario) : task.valor_unitario;
    const parsedQuantity = quantidade !== undefined ? parseInt(quantidade) : task.quantidade;
    let parsedTotal = valor_total !== undefined ? parseMoney(valor_total) : task.valor_total;

    if (parsedTotal === 0 && parsedUnit > 0) {
      parsedTotal = parsedUnit * parsedQuantity;
    }

    try {
      const updateQuery = `
        UPDATE tasks SET 
          title = $1, description = $2, priority = $3, due_date = $4, assignee_id = $5,
          cliente = $6, sabor = $7, tamanho = $8, tipo_casca = $9, qtd_casca = $10, quantidade = $11,
          valor_unitario = $12, valor_total = $13, status_pagamento = $14, forma_pagamento = $15, vendedor = $16, product_id = $17,
          updated_at = NOW()
        WHERE id = $18 ${companyId ? 'AND company_id = $19' : ''}
      `;

      const updateParams = [
        title ?? task.title, description ?? task.description, priority ?? task.priority, due_date ?? task.due_date, assignee_id ?? task.assignee_id,
        cliente ?? task.cliente, sabor ?? task.sabor, tamanho ?? task.tamanho, tipo_casca ?? task.tipo_casca, qtd_casca ?? task.qtd_casca,
        parsedQuantity, parsedUnit, parsedTotal, status_pagamento ?? task.status_pagamento,
        forma_pagamento ?? task.forma_pagamento, vendedor ?? task.vendedor, product_id ?? task.product_id, req.params.id
      ];

      if (companyId) updateParams.push(companyId);

      await db.query(updateQuery, updateParams);
    } catch (upErr) {
      const simpleUpdateQuery = `
        UPDATE tasks SET title = $1, description = $2, priority = $3, due_date = $4, assignee_id = $5, updated_at = NOW() WHERE id = $6
      `;
      await db.query(simpleUpdateQuery, [
        title ?? task.title, description ?? task.description, priority ?? task.priority, due_date ?? task.due_date, assignee_id ?? task.assignee_id, req.params.id
      ]);
    }

    // 💸 Atualiza o lançamento no Financeiro
    await syncFinancialReceivable(req.params.id, cliente ?? task.cliente, parsedTotal, status_pagamento ?? task.status_pagamento, forma_pagamento ?? task.forma_pagamento, companyId);

    return res.json({ ok: true, valor_unitario: parsedUnit, valor_total: parsedTotal });
  } catch (err) {
    console.error('❌ Erro ao atualizar tarefa:', err);
    return res.status(500).json({ error: 'Erro ao atualizar tarefa.' });
  }
});

// MOVER TAREFA (DRAG AND DROP)
router.put('/tasks/:id/move', async (req, res) => {
  const { column_id, position } = req.body;
  const companyId = getCompanyId(req);

  if (!column_id) {
    return res.status(400).json({ error: 'A coluna de destino é obrigatória.' });
  }

  try {
    let checkQuery = 'SELECT * FROM tasks WHERE id = $1 AND deleted_at IS NULL';
    const params = [req.params.id];

    if (companyId) {
      checkQuery += ' AND company_id = $2';
      params.push(companyId);
    }

    const taskCheck = await db.query(checkQuery, params);
    if (taskCheck.rows.length === 0) return res.status(404).json({ error: 'Tarefa não encontrada.' });
    const task = taskCheck.rows[0];

    const targetColRes = await db.query('SELECT * FROM columns WHERE id = $1', [column_id]);
    const targetCol = targetColRes.rows[0];

    let newPosition = position;
    if (newPosition === undefined || newPosition === null) {
      const posCheck = await db.query('SELECT COALESCE(MAX(position), -1) as m FROM tasks WHERE column_id = $1', [column_id]);
      newPosition = posCheck.rows[0].m + 1;
    }

    await db.query('UPDATE tasks SET column_id = $1, position = $2, updated_at = NOW() WHERE id = $3', [column_id, newPosition, req.params.id]);

    if (targetCol && targetCol.name) {
      const colNameLower = targetCol.name.toLowerCase();
      const isCompletedColumn = colNameLower.includes('conclu') || 
                                colNameLower.includes('pronto') || 
                                colNameLower.includes('entregue') || 
                                colNameLower.includes('finaliz');

      if (isCompletedColumn) {
        // Dá baixa no estoque do produto associado
        if (task.product_id) {
          const itemQuantity = Number(task.quantidade) || 1;
          await deductStockForProduct(task.product_id, itemQuantity, companyId);
        }
        // Atualiza status financeiro para PAGO se concluído
        await syncFinancialReceivable(task.id, task.cliente, task.valor_total, 'PAGO', task.forma_pagamento, companyId);
      }
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error('❌ Erro ao mover tarefa:', err);
    return res.status(500).json({ error: 'Erro ao mover tarefa.' });
  }
});

// EXCLUIR TAREFA / PEDIDO
router.delete('/tasks/:id', async (req, res) => {
  const { id } = req.params;
  const companyId = getCompanyId(req);

  try {
    await db.query('DELETE FROM task_activities WHERE task_id = $1').catch(() => {});
    await db.query('DELETE FROM subtasks WHERE task_id = $1').catch(() => {});
    await db.query('DELETE FROM financial_records WHERE task_id = $1').catch(() => {});

    let deleteQuery = 'UPDATE tasks SET deleted_at = CURRENT_TIMESTAMP WHERE id = $1';
    const params = [id];

    if (companyId) {
      deleteQuery += ' AND company_id = $2';
      params.push(companyId);
    }

    deleteQuery += ' RETURNING id';

    const result = await db.query(deleteQuery, params);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Pedido não encontrado.' });
    }

    return res.json({ ok: true, message: 'Pedido removido com sucesso.' });
  } catch (err) {
    console.error('❌ Erro crítico ao excluir tarefa:', err);
    return res.status(500).json({ error: 'Erro ao excluir pedido.' });
  }
});

// CRIAR NOVA COLUNA
router.post('/columns', async (req, res) => {
  const { name } = req.body;
  const companyId = getCompanyId(req);

  try {
    let boardQuery = 'SELECT id FROM boards';
    if (companyId) boardQuery += ' WHERE company_id = $1';
    boardQuery += ' ORDER BY id LIMIT 1';

    const boardResult = await db.query(boardQuery, companyId ? [companyId] : []);
    const board = boardResult.rows[0];
    if (!board) return res.status(500).json({ error: 'Nenhum quadro encontrado.' });

    const posCheck = await db.query('SELECT COALESCE(MAX(position), -1) as m FROM columns WHERE board_id = $1', [board.id]);
    const maxPos = posCheck.rows[0].m;

    const result = await db.query(
      'INSERT INTO columns (board_id, name, position, company_id) VALUES ($1, $2, $3, $4) RETURNING id',
      [board.id, name, maxPos + 1, companyId]
    );

    return res.json({ id: result.rows[0].id });
  } catch (err) {
    console.error('❌ Erro ao criar coluna:', err);
    return res.status(500).json({ error: 'Erro ao criar coluna.' });
  }
});

/* ==========================================
   💬 HISTÓRICO E SUBTAREFAS
   ========================================== */

router.get('/tasks/:id/activities', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT task_activities.*, users.name as user_name, users.color as user_color
      FROM task_activities
      LEFT JOIN users ON task_activities.user_id = users.id
      WHERE task_id = $1
      ORDER BY task_activities.created_at DESC
    `, [req.params.id]);

    return res.json(result.rows || []);
  } catch (err) {
    console.error('❌ Erro ao buscar atividades da tarefa:', err);
    return res.status(500).json({ error: 'Erro ao buscar atividades.' });
  }
});

router.post('/tasks/:id/subtasks', async (req, res) => {
  const { title } = req.body;
  if (!title) return res.status(400).json({ error: 'O título da subtarefa é obrigatório.' });

  try {
    const posCheck = await db.query('SELECT COALESCE(MAX(position), -1) as m FROM subtasks WHERE task_id = $1', [req.params.id]);
    const maxPos = posCheck.rows[0].m;

    const result = await db.query(`
      INSERT INTO subtasks (task_id, title, position) 
      VALUES ($1, $2, $3) 
      RETURNING *
    `, [req.params.id, title, maxPos + 1]);

    return res.json(result.rows[0]);
  } catch (err) {
    console.error('❌ Erro ao criar subtarefa:', err);
    return res.status(500).json({ error: 'Erro ao criar subtarefa.' });
  }
});

router.put('/subtasks/:subtaskId/toggle', async (req, res) => {
  const { is_completed } = req.body;

  try {
    const result = await db.query(`
      UPDATE subtasks 
      SET is_completed = $1 
      WHERE id = $2 
      RETURNING *
    `, [is_completed, req.params.subtaskId]);

    return res.json(result.rows[0]);
  } catch (err) {
    console.error('❌ Erro ao alternar subtarefa:', err);
    return res.status(500).json({ error: 'Erro ao atualizar subtarefa.' });
  }
});

router.delete('/subtasks/:subtaskId', async (req, res) => {
  try {
    await db.query('DELETE FROM subtasks WHERE id = $1', [req.params.subtaskId]);
    return res.json({ ok: true });
  } catch (err) {
    console.error('❌ Erro ao deletar subtarefa:', err);
    return res.status(500).json({ error: 'Erro ao deletar subtarefa.' });
  }
});

module.exports = router;
