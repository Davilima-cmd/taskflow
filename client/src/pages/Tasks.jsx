import { useEffect, useState } from 'react';
import TaskModal from '../components/TaskModal.jsx';

export default function Tasks() {
  const [columns, setColumns] = useState([]);
  const [users, setUsers] = useState([]);
  const [modalState, setModalState] = useState(null);

  async function load() {
    const r = await fetch('/api/board', { credentials: 'include' });
    const data = await r.json();
    setColumns(data.columns || []);
  }

  useEffect(() => {
    load();
    fetch('/api/auth/users', { credentials: 'include' }).then((r) => r.json()).then(setUsers);
  }, []);

  const allTasks = columns.flatMap((col) =>
    col.tasks.map((t) => ({ ...t, columnName: col.name }))
  );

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

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Tarefas</h1>
          <p className="page-subtitle">Todas as tarefas de todos os quadros, em formato de lista.</p>
        </div>
      </div>

      <div className="card">
        {allTasks.length === 0 && <div className="empty-state">Nenhuma tarefa ainda. Crie uma no Quadro.</div>}
        {allTasks.map((task) => (
          <div
            key={task.id}
            className="task-list-row"
            style={{ cursor: 'pointer' }}
            onClick={() => setModalState({ task, columnId: task.column_id })}
          >
            <span className="task-list-title">{task.title}</span>
            <span className="task-list-col">{task.columnName}</span>
            <span className={`priority-pill priority-${task.priority}`}>{task.priority}</span>
            <span className="task-list-col">{task.due_date || '—'}</span>
            <span className="task-list-col">{task.assignee_name || 'Sem responsável'}</span>
          </div>
        ))}
      </div>

      {modalState && (
        <TaskModal
          task={modalState.task}
          columnId={modalState.columnId}
          users={users}
          onClose={() => setModalState(null)}
          onSave={(payload) => updateTask(modalState.task.id, payload)}
          onDelete={deleteTask}
        />
      )}
    </div>
  );
}
