const express = require('express');
const db = require('../db');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();
router.use(requireAuth);

/* ==========================================
   📦 FUNÇÃO DE BAIXA AUTOMÁTICA DE ESTOQUE
   ========================================== */
async function deductStockForProduct(productId, quantity = 1) {
  try {
    // 1. Busca os insumos da Ficha Técnica do produto
    const recipeQuery = `
      SELECT ingredient_id, quantity 
      FROM product_ingredients 
      WHERE product_id = $1
    `;
    const recipeRes = await db.query(recipeQuery, [productId]);

    // 2. Para cada ingrediente, desconta a quantidade multiplicada pela quantidade do pedido
    for (const item of recipeRes.rows) {
      const totalDeduction = Number(item.quantity) * Number(quantity);
      
      const updateStockQuery = `
        UPDATE ingredients 
        SET stock_quantity = GREATEST(0, stock_quantity - $1) 
        WHERE id = $2
      `;
      await db.query(updateStockQuery, [totalDeduction, item.ingredient_id]);
    }
  } catch (err) {
    console.error(`❌ Erro ao abater estoque para o produto ID ${productId}:`, err);
  }
}

/* ==========================================
   📦 ROTAS DE GERENCIAMENTO DE PRODUTOS
   ========================================== */

// 1. LISTAR PRODUTOS
router.get('/products', async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM products ORDER BY created_at DESC');
    return res.json(result.rows || []);
  } catch (err) {
    console.error('❌ Erro ao buscar produtos:', err);
    return res.status(500).json({ error: 'Erro ao buscar produtos.' });
  }
});

// 2. CADASTRAR PRODUTO
router.post('/products', async (req, res) => {
  const { name, description, price, cascas, image_url } = req.body;

  if (!name || price === undefined) {
    return res.status(400).json({ error: 'Nome e preço são obrigatórios.' });
  }

  try {
    const query = `
      INSERT INTO products (name, description, price, cascas, image_url)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `;
    const values = [name, description || '', parseFloat(price) || 0, parseInt(cascas) || 1, image_url || null];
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

  try {
    const checkProduct = await db.query('SELECT * FROM products WHERE id = $1', [id]);
    if (checkProduct.rows.length === 0) {
      return res.status(404).json({ error: 'Produto não encontrado.' });
    }

    const currentProduct = checkProduct.rows[0];

    const query = `
      UPDATE products
      SET name = $1, description = $2, price = $3, cascas = $4, image_url = $5, updated_at = NOW()
      WHERE id = $6
      RETURNING *
    `;
    const values = [
      name ?? currentProduct.name,
      description ?? currentProduct.description,
      price !== undefined ? parseFloat(price) : currentProduct.price,
      cascas !== undefined ? parseInt(cascas) : currentProduct.cascas,
      image_url !== undefined ? image_url : currentProduct.image_url,
      id
    ];

    const result = await db.query(query, values);
    return res.json(result.rows[0]);
  } catch (err) {
    console.error('❌ Erro ao atualizar produto:', err);
    return res.status(500).json({ error: 'Erro ao atualizar produto.' });
  }
});

// 4. EXCLUIR PRODUTO
router.delete('/products/:id', async (req, res) => {
  try {
    const result = await db.query('DELETE FROM products WHERE id = $1 RETURNING id', [req.params.id]);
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
   📋 ROTAS DO QUADRO KANBAN & TAREFAS
   ========================================== */

// RETORNA O QUADRO COM COLUNAS, TAREFAS E SUBTAREFAS
router.get('/', async (req, res) => {
  try {
    const boardResult = await db.query('SELECT * FROM boards ORDER BY id LIMIT 1');
    const board = boardResult.rows[0];
    
    if (!board) return res.json({ board: null, columns: [] });

    const columnsResult = await db.query('SELECT * FROM columns WHERE board_id = $1 ORDER BY position', [board.id]);
    const columns = columnsResult.rows;

    const tasksQuery = `
      SELECT tasks.*, users.name as assignee_name, users.color as assignee_color
      FROM tasks 
      LEFT JOIN users ON tasks.assignee_id = users.id
      WHERE tasks.board_id = $1 
      ORDER BY tasks.position
    `;
    const tasksResult = await db.query(tasksQuery, [board.id]);
    const tasks = tasksResult.rows || [];

    const subtasksResult = await db.query(`
      SELECT subtasks.* FROM subtasks 
      JOIN tasks ON subtasks.task_id = tasks.id 
      WHERE tasks.board_id = $1
      ORDER BY subtasks.position ASC
    `, [board.id]);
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

// CRIAR TAREFA / PEDIDO (AJUSTADO PARA ACEITAR SE SEM COLUMN_ID)
router.post('/tasks', async (req, res) => {
  const { 
    column_id, title, description, priority, due_date, assignee_id,
    cliente, sabor, tamanho, tipo_casca, qtd_casca, quantidade,
    valor_unitario, valor_total, status_pagamento, forma_pagamento, vendedor, product_id
  } = req.body;
  
  if (!title) return res.status(400).json({ error: 'O título do pedido é obrigatório.' });

  try {
    let targetColumnId = column_id;

    // Se o frontend não informou column_id, busca a primeira coluna disponível no banco
    if (!targetColumnId) {
      const firstColResult = await db.query('SELECT id FROM columns ORDER BY position ASC LIMIT 1');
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

    const insertQuery = `
      INSERT INTO tasks (
        board_id, column_id, title, description, priority, due_date, assignee_id, position,
        cliente, sabor, tamanho, tipo_casca, qtd_casca, quantidade,
        valor_unitario, valor_total, status_pagamento, forma_pagamento, vendedor, product_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
      RETURNING id
    `;

    const result = await db.query(insertQuery, [
      board_id, 
      targetColumnId, 
      title, 
      description || '', 
      priority || 'normal', 
      due_date || null, 
      assignee_id || null, 
      maxPos + 1,
      cliente || '', 
      sabor || 'Outro', 
      tamanho || '', 
      tipo_casca || 'Preto', 
      Number(qtd_casca) || 1, 
      Number(quantidade) || 1,
      parseFloat(valor_unitario) || 0.0, 
      parseFloat(valor_total) || 0.0, 
      status_pagamento || 'Pendente', 
      forma_pagamento || '', 
      vendedor || '', 
      product_id || null
    ]);
    
    const newTaskId = result.rows[0].id;
    const userId = req.session?.user?.id || null;

    if (userId) {
      await db.query(
        'INSERT INTO task_activities (task_id, user_id, action_text) VALUES ($1, $2, $3)',
        [newTaskId, userId, `criou a tarefa na coluna ${columnName}`]
      );
    }

    return res.json({ id: newTaskId });
  } catch (err) {
    console.error('❌ Erro ao criar tarefa:', err);
    return res.status(500).json({ error: 'Erro ao criar pedido.' });
  }
});

// ATUALIZAR TAREFA E REGISTRAR MUDANÇAS
router.put('/tasks/:id', async (req, res) => {
  const { 
    title, description, priority, due_date, assignee_id,
    cliente, sabor, tamanho, tipo_casca, qtd_casca, quantidade,
    valor_unitario, valor_total, status_pagamento, forma_pagamento, vendedor, product_id
  } = req.body;

  try {
    const taskCheck = await db.query('SELECT * FROM tasks WHERE id = $1', [req.params.id]);
    if (taskCheck.rows.length === 0) return res.status(404).json({ error: 'Tarefa não encontrada.' });
    const task = taskCheck.rows[0];

    let activityLogs = [];
    if (priority && priority !== task.priority) {
      activityLogs.push(`alterou a prioridade de "${task.priority}" para "${priority}"`);
    }
    if (title && title !== task.title) {
      activityLogs.push(`alterou o título para "${title}"`);
    }

    const updateQuery = `
      UPDATE tasks SET 
        title = $1, description = $2, priority = $3, due_date = $4, assignee_id = $5,
        cliente = $6, sabor = $7, tamanho = $8, tipo_casca = $9, qtd_casca = $10, quantidade = $11,
        valor_unitario = $12, valor_total = $13, status_pagamento = $14, forma_pagamento = $15, vendedor = $16, product_id = $17
      WHERE id = $18
    `;

    await db.query(updateQuery, [
      title ?? task.title,
      description ?? task.description,
      priority ?? task.priority,
      due_date ?? task.due_date,
      assignee_id ?? task.assignee_id,
      cliente ?? task.cliente,
      sabor ?? task.sabor,
      tamanho ?? task.tamanho,
      tipo_casca ?? task.tipo_casca,
      qtd_casca ?? task.qtd_casca,
      quantidade ?? task.quantidade,
      valor_unitario ?? task.valor_unitario,
      valor_total ?? task.valor_total,
      status_pagamento ?? task.status_pagamento,
      forma_pagamento ?? task.forma_pagamento,
      vendedor ?? task.vendedor,
      product_id ?? task.product_id,
      req.params.id
    ]);

    const userId = req.session?.user?.id || null;
    if (userId) {
      for (const log of activityLogs) {
        await db.query(
          'INSERT INTO task_activities (task_id, user_id, action_text) VALUES ($1, $2, $3)',
          [req.params.id, userId, log]
        );
      }
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error('❌ Erro ao atualizar tarefa:', err);
    return res.status(500).json({ error: 'Erro ao atualizar tarefa.' });
  }
});

// MOVER TAREFA (DRAG AND DROP) + BAIXA NO ESTOQUE AO CONCLUIR
router.put('/tasks/:id/move', async (req, res) => {
  const { column_id, position } = req.body;

  if (!column_id) {
    return res.status(400).json({ error: 'A coluna de destino é obrigatória.' });
  }

  try {
    const taskCheck = await db.query('SELECT * FROM tasks WHERE id = $1', [req.params.id]);
    if (taskCheck.rows.length === 0) return res.status(404).json({ error: 'Tarefa não encontrada.' });
    const task = taskCheck.rows[0];
    const oldColumnId = task.column_id;

    let newPosition = position;
    if (newPosition === undefined || newPosition === null) {
      const posCheck = await db.query('SELECT COALESCE(MAX(position), -1) as m FROM tasks WHERE column_id = $1', [column_id]);
      newPosition = posCheck.rows[0].m + 1;
    }

    await db.query('UPDATE tasks SET column_id = $1, position = $2 WHERE id = $3', [column_id, newPosition, req.params.id]);

    if (oldColumnId !== column_id) {
      const colCheck = await db.query('SELECT name FROM columns WHERE id = $1', [column_id]);
      const columnName = colCheck.rows[0]?.name || 'Nova Coluna';
      
      const userId = req.session?.user?.id || null;
      if (userId) {
        await db.query(
          'INSERT INTO task_activities (task_id, user_id, action_text) VALUES ($1, $2, $3)',
          [req.params.id, userId, `moveu o card para "${columnName}"`]
        );
      }

      // 🚨 Se movido para coluna "Concluído" ou "Entregue", realiza a baixa de estoque
      const isConcluded = ['concluido', 'concluído', 'entregue', 'pronto', 'done'].includes(columnName.toLowerCase().trim());
      if (isConcluded && task.product_id) {
        await deductStockForProduct(task.product_id, task.quantidade || 1);
      }
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error('❌ Erro ao mover tarefa:', err);
    return res.status(500).json({ error: 'Erro ao mover tarefa.' });
  }
});

// EXCLUIR TAREFA
router.delete('/tasks/:id', async (req, res) => {
  try {
    await db.query('DELETE FROM tasks WHERE id = $1', [req.params.id]);
    return res.json({ ok: true });
  } catch (err) {
    console.error('❌ Erro ao excluir tarefa:', err);
    return res.status(500).json({ error: 'Erro ao excluir tarefa.' });
  }
});

// CRIAR NOVA COLUNA
router.post('/columns', async (req, res) => {
  const { name } = req.body;

  try {
    const boardResult = await db.query('SELECT id FROM boards ORDER BY id LIMIT 1');
    const board = boardResult.rows[0];
    if (!board) return res.status(500).json({ error: 'Nenhum quadro encontrado.' });

    const posCheck = await db.query('SELECT COALESCE(MAX(position), -1) as m FROM columns WHERE board_id = $1', [board.id]);
    const maxPos = posCheck.rows[0].m;

    const result = await db.query(
      'INSERT INTO columns (board_id, name, position) VALUES ($1, $2, $3) RETURNING id',
      [board.id, name, maxPos + 1]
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

// BUSCAR HISTÓRICO DE UMA TAREFA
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

// CRIAR SUBTAREFA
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

    const userId = req.session?.user?.id || null;
    if (userId) {
      await db.query(
        'INSERT INTO task_activities (task_id, user_id, action_text) VALUES ($1, $2, $3)',
        [req.params.id, userId, `adicionou a subtarefa "${title}"`]
      );
    }

    return res.json(result.rows[0]);
  } catch (err) {
    console.error('❌ Erro ao criar subtarefa:', err);
    return res.status(500).json({ error: 'Erro ao criar subtarefa.' });
  }
});

// ALTERNAR ESTADO DA SUBTAREFA
router.put('/subtasks/:subtaskId/toggle', async (req, res) => {
  const { is_completed } = req.body;

  try {
    const result = await db.query(`
      UPDATE subtasks 
      SET is_completed = $1 
      WHERE id = $2 
      RETURNING *
    `, [is_completed, req.params.subtaskId]);

    const subtask = result.rows[0];
    if (!subtask) return res.status(404).json({ error: 'Subtarefa não encontrada.' });

    const statusText = is_completed ? 'concluiu' : 'desmarcou';
    const userId = req.session?.user?.id || null;
    if (userId) {
      await db.query(
        'INSERT INTO task_activities (task_id, user_id, action_text) VALUES ($1, $2, $3)',
        [subtask.task_id, userId, `${statusText} a subtarefa "${subtask.title}"`]
      );
    }

    return res.json(subtask);
  } catch (err) {
    console.error('❌ Erro ao alternar subtarefa:', err);
    return res.status(500).json({ error: 'Erro ao atualizar subtarefa.' });
  }
});

// EXCLUIR SUBTAREFA
router.delete('/subtasks/:subtaskId', async (req, res) => {
  try {
    const checkResult = await db.query('SELECT task_id, title FROM subtasks WHERE id = $1', [req.params.subtaskId]);
    const subtask = checkResult.rows[0];

    if (subtask) {
      await db.query('DELETE FROM subtasks WHERE id = $1', [req.params.subtaskId]);
      
      const userId = req.session?.user?.id || null;
      if (userId) {
        await db.query(
          'INSERT INTO task_activities (task_id, user_id, action_text) VALUES ($1, $2, $3)',
          [subtask.task_id, userId, `removeu a subtarefa "${subtask.title}"`]
        );
      }
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error('❌ Erro ao deletar subtarefa:', err);
    return res.status(500).json({ error: 'Erro ao deletar subtarefa.' });
  }
});

module.exports = router;
