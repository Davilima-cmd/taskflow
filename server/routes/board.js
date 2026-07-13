const express = require('express');
const db = require('../db');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();
router.use(requireAuth);

// Retorna o quadro principal com colunas e tarefas (agora incluindo os campos do pedido)
router.get('/', (req, res) => {
  db.get('SELECT * FROM boards ORDER BY id LIMIT 1', (err, board) => {
    if (err) return res.status(500).json({ error: 'Erro ao buscar quadro.' });
    if (!board) return res.json({ board: null, columns: [] });

    db.all('SELECT * FROM columns WHERE board_id = ? ORDER BY position', [board.id], (err, columns) => {
      if (err) return res.status(500).json({ error: 'Erro ao buscar colunas.' });

      db.all(
        `SELECT tasks.*, users.name as assignee_name, users.color as assignee_color
         FROM tasks LEFT JOIN users ON tasks.assignee_id = users.id
         WHERE tasks.board_id = ? ORDER BY tasks.position`,
        [board.id],
        (err, tasks) => {
          if (err) return res.status(500).json({ error: 'Erro ao buscar tarefas.' });

          const columnsWithTasks = columns.map((col) => ({
            ...col,
            tasks: (tasks || []).filter((t) => t.column_id === col.id),
          }));

          res.json({ board, columns: columnsWithTasks });
        }
      );
    });
  });
});

// Criar tarefa/pedido com campos personalizados
router.post('/tasks', (req, res) => {
  const { 
    column_id, title, description, priority, due_date, assignee_id,
    cliente, sabor, tamanho, tipo_casca, qtd_casca, quantidade,
    valor_unitario, valor_total, status_pagamento, forma_pagamento, vendedor
  } = req.body;
  
  if (!column_id || !title) return res.status(400).json({ error: 'Coluna e título são obrigatórios.' });

  db.get('SELECT * FROM columns WHERE id = ?', [column_id], (err, col) => {
    if (err || !col) return res.status(404).json({ error: 'Coluna não encontrada.' });

    db.get('SELECT COALESCE(MAX(position), -1) as m FROM tasks WHERE column_id = ?', [column_id], (err, row) => {
      const maxPos = row ? row.m : -1;

      db.run(
        `INSERT INTO tasks (
          board_id, column_id, title, description, priority, due_date, assignee_id, position,
          cliente, sabor, tamanho, tipo_casca, qtd_casca, quantidade,
          valor_unitario, valor_total, status_pagamento, forma_pagamento, vendedor
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          col.board_id, column_id, title, description || '', priority || 'normal', due_date || null, assignee_id || null, maxPos + 1,
          cliente || '', sabor || 'Outro', tamanho || '', tipo_casca || 'Preto', Number(qtd_casca) || 1, Number(quantidade) || 1,
          parseFloat(valor_unitario) || 0.0, parseFloat(valor_total) || 0.0, status_pagamento || 'Pendente', forma_pagamento || '', vendedor || ''
        ],
        function (err) {
          if (err) return res.status(500).json({ error: 'Erro ao criar tarefa.' });
          res.json({ id: this.lastID });
        }
      );
    });
  });
});

// Atualizar tarefa/pedido (Permite alterar todos os campos na janela de detalhes)
router.put('/tasks/:id', (req, res) => {
  const { 
    title, description, priority, due_date, assignee_id,
    cliente, sabor, tamanho, tipo_casca, qtd_casca, quantidade,
    valor_unitario, valor_total, status_pagamento, forma_pagamento, vendedor
  } = req.body;

  db.get('SELECT * FROM tasks WHERE id = ?', [req.params.id], (err, task) => {
    if (err || !task) return res.status(404).json({ error: 'Tarefa não encontrada.' });

    db.run(
      `UPDATE tasks SET 
        title = ?, description = ?, priority = ?, due_date = ?, assignee_id = ?,
        cliente = ?, sabor = ?, tamanho = ?, tipo_casca = ?, qtd_casca = ?, quantidade = ?,
        valor_unitario = ?, valor_total = ?, status_pagamento = ?, forma_pagamento = ?, vendedor = ?
       WHERE id = ?`,
      [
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
      ],
      function (err) {
        if (err) return res.status(500).json({ error: 'Erro ao atualizar tarefa.' });
        res.json({ ok: true });
      }
    );
  });
});

// Mover tarefa entre colunas / reordenar (drag and drop)
router.put('/tasks/:id/move', (req, res) => {
  const { column_id, position } = req.body;

  db.run(
    'UPDATE tasks SET column_id = ?, position = ? WHERE id = ?',
    [column_id, position, req.params.id],
    function (err) {
      if (err) return res.status(500).json({ error: 'Erro ao mover tarefa.' });
      res.json({ ok: true });
    }
  );
});

// Excluir tarefa
router.delete('/tasks/:id', (req, res) => {
  db.run('DELETE FROM tasks WHERE id = ?', [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: 'Erro ao excluir tarefa.' });
    res.json({ ok: true });
  });
});

// Criar nova coluna
router.post('/columns', (req, res) => {
  const { name } = req.body;

  db.get('SELECT * FROM boards ORDER BY id LIMIT 1', (err, board) => {
    if (err || !board) return res.status(500).json({ error: 'Nenhum quadro encontrado.' });

    db.get('SELECT COALESCE(MAX(position), -1) as m FROM columns WHERE board_id = ?', [board.id], (err, row) => {
      const maxPos = row ? row.m : -1;

      db.run(
        'INSERT INTO columns (board_id, name, position) VALUES (?, ?, ?)',
        [board.id, name, maxPos + 1],
        function (err) {
          if (err) return res.status(500).json({ error: 'Erro ao criar coluna.' });
          res.json({ id: this.lastID });
        }
      );
    });
  });
});

module.exports = router;
