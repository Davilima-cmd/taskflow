import { useEffect, useState } from 'react';
import TaskModal from '../components/TaskModal.jsx';

const PRIORITY_LABEL = { low: 'Baixa', normal: 'Normal', high: 'Alta' };

export default function Board() {
  const [board, setBoard] = useState(null);
  const [columns, setColumns] = useState([]);
  const [users, setUsers] = useState([]);
  const [modalState, setModalState] = useState(null); // { task, columnId } | null
  const [dragOverCol, setDragOverCol] = useState(null);
  const [newColumnName, setNewColumnName] = useState('');
  const [addingColumn, setAddingColumn] = useState(false);

  async function load() {
    const r = await fetch('/api/board', { credentials: 'include' });
    const data = await r.json();
    setBoard(data.board);
    setColumns(data.columns || []);
  }

  useEffect(() => {
    load();
    fetch('/api/auth/users', { credentials: 'include' })
      .then((r) => r.json())
      .then(setUsers);
  }, []);

  async function createTask(payload) {
    await fetch('/api/board/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    setModalState(null);
    load();
  }

  async function updateTask(id, payload) {
    await fetch(`/api/board/tasks/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    setModalState(null);
    load();
  }

  async function deleteTask(id) {
    await fetch(`/api/board/tasks/${id}`, { method: 'DELETE', credentials: 'include' });
    setModalState(null);
    load();
  }

  async function moveTask(taskId, columnId, position) {
    await fetch(`/api/board/tasks/${taskId}/move`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ column_id: columnId, position }),
    });
    load();
  }

  async function addColumn() {
    if (!newColumnName.trim()) return;
    await fetch('/api/board/columns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ name: newColumnName.trim() }),
    });
    setNewColumnName('');
    setAddingColumn(false);
    load();
  }

  function handleDrop(e, col) {
    e.preventDefault();
    setDragOverCol(null);
    const taskId = e.dataTransfer.getData('text/task-id');
    if (!taskId) return;
    const newPosition = col.tasks.length;
    moveTask(taskId, col.id, newPosition);
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{board?.name || 'Quadro'}</h1>
          <p className="page-subtitle">Arraste os cartões entre as colunas para atualizar o status.</p>
        </div>
      </div>

      <div className="board-columns">
        {columns.map((col) => (
          <div
            key={col.id}
            className={'board-column' + (dragOverCol === col.id ? ' drag-over' : '')}
            onDragOver={(e) => { e.preventDefault(); setDragOverCol(col.id); }}
            onDragLeave={() => setDragOverCol(null)}
            onDrop={(e) => handleDrop(e, col)}
          >
            <div className="board-column-header">
              <span>{col.name}</span>
              <span className="column-count">{col.tasks.length}</span>
            </div>

            {col.tasks.map((task) => (
              <div
                key={task.id}
                className="task-card"
                draggable
                onDragStart={(e) => e.dataTransfer.setData('text/task-id', task.id)}
                onClick={() => setModalState({ task, columnId: col.id })}
              >
                <div className="task-title">{task.title}</div>
                <div className="task-meta">
                  <span className={`priority-pill priority-${task.priority}`}>
                    {PRIORITY_LABEL[task.priority]}
                  </span>
                  {task.due_date && <span className="due-date">{task.due_date}</span>}
                  {task.assignee_name && (
                    <span className="avatar" style={{ width: 22, height: 22, fontSize: 10, background: task.assignee_color }}>
                      {task.assignee_name[0]}
                    </span>
                  )}
                </div>
              </div>
            ))}

            <button className="add-task-btn" onClick={() => setModalState({ task: null, columnId: col.id })}>
              + Adicionar tarefa
            </button>
          </div>
        ))}

        <div className="board-column add-column">
          {addingColumn ? (
            <div>
              <input
                autoFocus
                placeholder="Nome da coluna"
                value={newColumnName}
                onChange={(e) => setNewColumnName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addColumn()}
                style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid var(--line)', marginBottom: 8 }}
              />
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn" onClick={addColumn}>Adicionar</button>
                <button className="btn-ghost btn" onClick={() => setAddingColumn(false)}>Cancelar</button>
              </div>
            </div>
          ) : (
            <button className="add-task-btn" onClick={() => setAddingColumn(true)}>
              + Nova coluna
            </button>
          )}
        </div>
      </div>

      {modalState && (
        <TaskModal
          task={modalState.task}
          columnId={modalState.columnId}
          users={users}
          onClose={() => setModalState(null)}
          onSave={(payload) =>
            modalState.task ? updateTask(modalState.task.id, payload) : createTask(payload)
          }
          onDelete={deleteTask}
        />
      )}
    </div>
  );
}
