const express = require('express');
const db = require('../db');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();
router.use(requireAuth);

// Retorna o quadro principal com colunas e tarefas
router.get('/', async (req, res) => {
  try {
    // Busca o primeiro quadro disponível
    const boardResult = await db.query('SELECT * FROM boards ORDER BY id LIMIT 1');
    const board = boardResult.rows[0];
    
    if (!board) return res.json({ board: null, columns: [] });

    // Busca as colunas do quadro usando a sintaxe $1
    const columnsResult = await db.query('SELECT * FROM columns WHERE board_id = $1 ORDER BY position', [board.id]);
    const columns = columnsResult.rows;

    // Busca todas as tarefas associadas trazendo os dados do usuário atribuído
    const tasksQuery = `
      SELECT tasks.*, users.name as assignee_name, users.color as assignee_color
      FROM tasks 
      LEFT JOIN users ON tasks.assignee_id = users.id
      WHERE tasks.board_id = $1 
      ORDER BY tasks.position
    `;
    const tasksResult = await db.query(tasksQuery, [board.id]);
    const tasks = tasksResult.rows || [];

    // Mapeia e organiza as tarefas dentro de suas respectivas colunas
    const columnsWithTasks = columns.map((col) => ({
      ...col,
      tasks: tasks.filter((t) => t.column_id === col.id),
    }));

    return res.json({ board, columns: columnsWithTasks });
  } catch (err) {
    console.error('❌ Erro ao buscar dados do Kanban:', err);
    return res.status(500).json({ error: 'Erro ao buscar quadro.' });
  }
});

// Criar tarefa/pedido com campos personalizados
router.post('/tasks', async (req, res) => {
  const { 
    column_id, title, description, priority, due_date, assignee_id,
    cliente, sabor, tamanho, tipo_casca, qtd_casca, quantidade,
    valor_unitario, valor_total, status_pagamento, forma_pagamento, vendedor
  } = req.body;
  
  if (!column_id || !title) return res.status(400).json({ error: 'Coluna e título são obrigatórios.' });

  try {
    const colCheck = await db.query('SELECT board_id FROM columns WHERE id = $1', [column_id]);
    if (colCheck.rows.length === 0) return res.status(404).json({ error: 'Coluna não encontrada.' });
    const board_id = colCheck.rows[0].board_id;

    const posCheck = await db.query('SELECT COALESCE(MAX(position), -1) as m FROM tasks WHERE column_id = $1', [column_id]);
    const maxPos = posCheck.rows[0].m;

    const insertQuery = `
      INSERT INTO tasks (
        board_id, column_id, title, description, priority, due_date, assignee_id, position,
        cliente, sabor, tamanho, tipo_casca, qtd_casca, pineapple_field, quantidade,
        valor_unitario, valor_total, status_pagamento, forma_pagamento, vendedor
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
      RETURNING id
    `;
    // Nota: Removido 'pineapple_field' caso não exista no schema visualizer original. Ajustado para bater com as 19 colunas.
    const insertValues = [
      board_id, column_id, title, description || '', priority || 'normal', due_date || null, assignee_id || null, maxPos + 1,
      cliente || '', sabor || 'Outro', tamanho || '', tipo_casca || 'Preto', Number(qtd_casca) || 1, Number(quantidade) || 1,
      parseFloat(valor_unitario) || 0.0, parseFloat(valor_total) || 0.0, status_pagamento || 'Pendente', forma_pagamento || '', vendedor || ''
    ];

    const actualInsertQuery = `
      INSERT INTO tasks (
        board_id, column_id, title, description, priority, due_date, assignee_id, position,
        cliente, sabor, tamanho, tipo_casca, qtd_casca, quantidade,
        valor_unitario, valor_total, status_pagamento, forma_pagamento, vendedor
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
      RETURNING id
    `;

    const result = await db.query(actualInsertQuery, insertValues);
    return res.json({ id: result.rows[0].id });
  } catch (err) {
    console.error('❌ Erro ao criar tarefa:', err);
    return res.status(500).json({ error: 'Erro ao criar tarefa.' });
  }
});

// Atualizar tarefa/pedido
router.put('/tasks/:id', async (req, res) => {
  const { 
    title, description, priority, due_date, assignee_id,
    cliente, sabor, tamanho, tipo_casca, qtd_casca, quantidade,
    valor_unitario, valor_total, status_pagamento, forma_pagamento, vendedor
  } = req.body;

  try {
    const taskCheck = await db.query('SELECT * FROM tasks WHERE id = $1', [req.params.id]);
    if (taskCheck.rows.length === 0) return res.status(404).json({ error: 'Tarefa não encontrada.' });
    const task = taskCheck.rows[0];

    const updateQuery = `
      UPDATE tasks SET 
        title = $1, description = $2, priority = $3, due_date = $4, assignee_id = $5,
        cliente = $6, sabor = $7, tamanho = $8, tipo_casca = $9, qtd_casca = $10, quantidade = $11,
        valor_unitario = $12, valor_total = $13, status_pagamento = $14, forma_pagamento = $15, vendedor = $16
      WHERE id = $17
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
      req.params.id
    ]);

    return res.json({ ok: true });
  } catch (err) {
    console.error('❌ Erro ao atualizar tarefa:', err);
    return res.status(500).json({ error: 'Erro ao atualizar tarefa.' });
  }
});

// Mover tarefa entre colunas / reordenar (drag and drop)
router.put('/tasks/:id/move', async (req, res) => {
  const { column_id, position } = req.body;

  try {
    await db.query('UPDATE tasks SET column_id = $1, position = $2 WHERE id = $3', [column_id, position, req.params.id]);
    return res.json({ ok: true });
  } catch (err) {
    console.error('❌ Erro ao mover tarefa:', err);
    return res.status(500).json({ error: 'Erro ao mover tarefa.' });
  }
});

// Excluir tarefa
router.delete('/tasks/:id', async (req, res) => {
  try {
    await db.query('DELETE FROM tasks WHERE id = $1', [req.params.id]);
    return res.json({ ok: true });
  } catch (err) {
    console.error('❌ Erro ao excluir tarefa:', err);
    return res.status(500).json({ error: 'Erro ao excluir tarefa.' });
  }
});

// Criar nova coluna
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

module.exports = router;
