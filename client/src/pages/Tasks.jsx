import React, { useEffect, useState, useCallback, useMemo } from 'react';
import TaskModal from '../components/TaskModal.jsx';

// Helper para extrair as iniciais de um nome
const initials = (name = '') => {
  if (!name) return '';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
};

export default function Tasks() {
  const [columns, setColumns] = useState([]);
  const [users, setUsers] = useState([]);
  const [modalState, setModalState] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);

  // Busca os dados do quadro principal
  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/board', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setColumns(data.columns || []);
      }
    } catch (err) {
      console.error('❌ Erro ao carregar tarefas:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Busca lista de usuários
  const fetchUsers = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/users', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setUsers(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('❌ Erro ao carregar usuários:', err);
    }
  }, []);

  useEffect(() => {
    load();
    fetchUsers();
  }, [load, fetchUsers]);

  // Aplana todas as tarefas em uma única lista e inclui o nome da coluna de origem
  const allTasks = useMemo(() => {
    return columns.flatMap((col) =>
      (col.tasks || []).map((t) => ({ ...t, columnName: col.name }))
    );
  }, [columns]);

  // Filtra as tarefas pelo termo de busca (título, coluna ou responsável)
  const filteredTasks = useMemo(() => {
    const search = searchTerm.toLowerCase().trim();
    if (!search) return allTasks;

    return allTasks.filter((task) => {
      const title = task.title ? task.title.toLowerCase() : '';
      const colName = task.columnName ? task.columnName.toLowerCase() : '';
      const assignee = task.assignee_name ? task.assignee_name.toLowerCase() : '';

      return title.includes(search) || colName.includes(search) || assignee.includes(search);
    });
  }, [allTasks, searchTerm]);

  // Atualizar tarefa
  async function updateTask(id, payload) {
    try {
      const res = await fetch(`/api/board/tasks/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        setModalState(null);
        load();
      } else {
        alert('Erro ao atualizar tarefa.');
      }
    } catch (err) {
      console.error('❌ Erro ao atualizar tarefa:', err);
    }
  }

  // Deletar tarefa
  async function deleteTask(id) {
    try {
      const res = await fetch(`/api/board/tasks/${id}`, {
        method: 'DELETE',
        credentials: 'include'
      });

      if (res.ok) {
        setModalState(null);
        load();
      } else {
        alert('Erro ao excluir tarefa.');
      }
    } catch (err) {
      console.error('❌ Erro ao excluir tarefa:', err);
    }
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
            <tr
              style={{
                borderBottom: '1px solid var(--glass-border)',
                background: 'rgba(255, 255, 255, 0.02)',
                color: 'var(--ink-soft)',
                fontSize: '11px',
                textTransform: 'uppercase',
                letterSpacing: '0.05em'
              }}
            >
              <th style={{ padding: '16px' }}>Tarefa</th>
              <th style={{ padding: '16px' }}>Status / Coluna</th>
              <th style={{ padding: '16px' }}>Prioridade</th>
              <th style={{ padding: '16px' }}>Data de Entrega</th>
              <th style={{ padding: '16px' }}>Responsável</th>
            </tr>
          </thead>
          <tbody style={{ fontSize: '13.5px' }}>
            {loading ? (
              <tr>
                <td colSpan="5" style={{ padding: '32px', textAlign: 'center', color: 'var(--ink-soft)' }}>
                  Carregando tarefas...
                </td>
              </tr>
            ) : filteredTasks.length === 0 ? (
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
                    <span
                      style={{
                        padding: '4px 10px',
                        borderRadius: '8px',
                        fontSize: '11px',
                        fontWeight: 600,
                        background: 'rgba(255, 255, 255, 0.06)',
                        color: 'var(--ink)',
                        border: '1px solid var(--glass-border)'
                      }}
                    >
                      📁 {task.columnName}
                    </span>
                  </td>

                  {/* Prioridade */}
                  <td style={{ padding: '14px 16px' }}>
                    <span className={`priority-pill priority-${task.priority || 'normal'}`}>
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
                        <div
                          className="avatar"
                          style={{
                            width: '26px',
                            height: '26px',
                            fontSize: '10px',
                            background: 'var(--accent)'
                          }}
                        >
                          {initials(task.assignee_name)}
                        </div>
                        <span style={{ color: 'var(--ink)', fontSize: '13px' }}>{task.assignee_name}</span>
                      </div>
                    ) : (
                      <span style={{ color: 'var(--ink-muted)', fontSize: '12px', fontStyle: 'italic' }}>
                        Sem responsável
                      </span>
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
