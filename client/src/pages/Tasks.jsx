import { useEffect, useState } from 'react';
import TaskModal from '../components/TaskModal.jsx';

const initials = (name = '') =>
  name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

export default function Tasks() {
  const [columns, setColumns] = useState([]);
  const [users, setUsers] = useState([]);
  const [modalState, setModalState] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');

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

  const filteredTasks = allTasks.filter((task) => {
    const search = searchTerm.toLowerCase().trim();
    const title = task.title ? task.title.toLowerCase() : '';
    const colName = task.columnName ? task.columnName.toLowerCase() : '';
    const assignee = task.assignee_name ? task.assignee_name.toLowerCase() : '';
    return title.includes(search) || colName.includes(search) || assignee.includes(search);
  });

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
    <div style={{ padding: '8px 4px', color: 'var(--ink)' }}>
      {/* Cabeçalho */}
      <div className="page-header">
        <div>
          <h1 className="page-title">✅ Lista de Tarefas</h1>
          <p className="page-subtitle">Visão geral unificada de todas as demandas dos quadros</p>
        </div>
      </div>

      {/* Barra de Pesquisa */}
      <div style={{ marginBottom: '20px', maxWidth: '420px' }} className="field">
        <input 
          type="text" 
          placeholder="Filtrar por título, coluna ou responsável..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {/* Tabela em Liquid Glass */}
      <div className="card" style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '780px' }}>
          <thead>
            <tr style={{ 
              borderBottom: '1px solid var(--glass-border)', 
              background: 'rgba(255, 255, 255, 0.02)',
              color: 'var(--ink-soft)',
              fontSize: '11px',
              textTransform: 'uppercase',
              letterSpacing: '0.05em'
            }}>
              <th style={{ padding: '16px' }}>Tarefa</th>
              <th style={{ padding: '16px' }}>Status / Coluna</th>
              <th style={{ padding: '16px' }}>Prioridade</th>
              <th style={{ padding: '16px' }}>Data de Entrega</th>
              <th style={{ padding: '16px' }}>Responsável</th>
            </tr>
          </thead>
          <tbody style={{ fontSize: '13.5px' }}>
            {filteredTasks.length === 0 ? (
              <tr>
                <td colSpan="5" style={{ padding: '32px', textAlign: 'center', color: 'var(--ink-soft)' }}>
                  Nenhuma tarefa encontrada.
                </td>
              </tr>
            ) : (
              filteredTasks.map((task) => (
                <tr
                  key={task.id}
                  onClick={() => setModalState({ task, columnId: task.column_id })}
                  style={{
                    borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
                    cursor: 'pointer',
                    transition: 'background 0.2s ease'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255, 255, 255, 0.04)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  {/* Título da Tarefa */}
                  <td style={{ padding: '14px 16px', fontWeight: 600, color: 'var(--ink)' }}>
                    {task.title}
                  </td>

                  {/* Coluna / Status */}
                  <td style={{ padding: '14px 16px' }}>
                    <span style={{
                      padding: '4px 10px',
                      borderRadius: '8px',
                      fontSize: '11px',
                      fontWeight: 600,
                      background: 'rgba(255, 255, 255, 0.06)',
                      color: 'var(--ink)',
                      border: '1px solid var(--glass-border)'
                    }}>
                      📁 {task.columnName}
                    </span>
                  </td>

                  {/* Prioridade */}
                  <td style={{ padding: '14px 16px' }}>
                    <span className={`priority-pill priority-${task.priority}`}>
                      {task.priority || 'normal'}
                    </span>
                  </td>

                  {/* Data de Entrega */}
                  <td style={{ padding: '14px 16px', color: 'var(--ink-soft)', fontFamily: 'monospace', fontSize: '12px' }}>
                    {task.due_date ? `📅 ${task.due_date}` : '—'}
                  </td>

                  {/* Responsável */}
                  <td style={{ padding: '14px 16px' }}>
                    {task.assignee_name ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div className="avatar" style={{ width: '26px', height: '26px', fontSize: '10px', background: 'var(--accent)' }}>
                          {initials(task.assignee_name)}
                        </div>
                        <span style={{ color: 'var(--ink)', fontSize: '13px' }}>{task.assignee_name}</span>
                      </div>
                    ) : (
                      <span style={{ color: 'var(--ink-muted)', fontSize: '12px', italic: 'true' }}>Sem responsável</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal de Detalhes / Edição */}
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
