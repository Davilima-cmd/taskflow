import { useEffect, useState } from 'react';
import TaskModal from '../components/TaskModal.jsx';

export default function Board() {
  const [board, setBoard] = useState(null);
  const [columns, setColumns] = useState([]);
  const [users, setUsers] = useState([]);
  const [modalState, setModalState] = useState(null); // { task, columnId } | null
  const [dragOverCol, setDragOverCol] = useState(null);
  const [viewType, setViewType] = useState('quadro'); // 'quadro' | 'lista'

  // Estados para Filtros
  const [filterVendedor, setFilterVendedor] = useState('Todos');
  const [filterSabor, setFilterSabor] = useState('Todos');
  const [filterPagamento, setFilterPagamento] = useState('Todos');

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

  function handleDrop(e, col) {
    e.preventDefault();
    setDragOverCol(null);
    const taskId = e.dataTransfer.getData('text/task-id');
    if (!taskId) return;
    const newPosition = col.tasks.length;
    moveTask(taskId, col.id, newPosition);
  }

  // Coleta todas as tarefas de todas as colunas para calcular os totais gerais
  const allTasks = columns.reduce((acc, col) => [...acc, ...(col.tasks || [])], []);

  // Aplica os filtros selecionados no topo
  const filterTasks = (tasksList) => {
    return (tasksList || []).filter((t) => {
      const matchVendedor = filterVendedor === 'Todos' || t.vendedor === filterVendedor;
      const matchSabor = filterSabor === 'Todos' || t.sabor === filterSabor;
      const matchPagamento = filterPagamento === 'Todos' || t.status_pagamento === filterPagamento;
      return matchVendedor && matchSabor && matchPagamento;
    });
  };

  // Cálculos das Métricas (Cards informativos do topo)
  const filteredAllTasks = filterTasks(allTasks);
  const totalPedidos = filteredAllTasks.length;
  const faturamentoTotal = filteredAllTasks.reduce((sum, t) => sum + (t.valor_total || 0), 0);
  const qtdPagos = filteredAllTasks.filter((t) => t.status_pagamento === 'Pago').length;
  const qtdPendentes = filteredAllTasks.filter((t) => t.status_pagamento === 'Pendente').length;

  // Listas dinâmicas para preencher as caixas de filtros baseado nos dados salvos
  const saboresDisponiveis = ['Todos', ...new Set(allTasks.map(t => t.sabor).filter(Boolean))];
  const vendedoresDisponiveis = ['Todos', ...new Set(allTasks.map(t => t.vendedor).filter(Boolean))];

  return (
    <div style={{ padding: '20px', maxWidth: '1600px', margin: '0 auto', fontFamily: 'sans-serif', color: '#fff' }}>
      
      {/* SEÇÃO SUPERIOR: Cabeçalho com Nome, Abas e Botão Novo Pedido */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <h1 style={{ fontSize: '24px', fontWeight: 'bold', margin: 0, color: '#f3f4f6' }}>
            {board?.name || "RED'ELICIAS 2027"}
          </h1>
          <div style={{ display: 'flex', gap: '5px', background: '#2d2d30', padding: '4px', borderRadius: '6px' }}>
            <button 
              onClick={() => setViewType('quadro')}
              style={{ padding: '6px 12px', borderRadius: '4px', border: 'none', cursor: 'pointer', fontWeight: '500', fontSize: '13px', background: viewType === 'quadro' ? '#4e4e50' : 'transparent', color: '#fff' }}
            >
              Quadro
            </button>
            <button 
              onClick={() => setViewType('lista')}
              style={{ padding: '6px 12px', borderRadius: '4px', border: 'none', cursor: 'pointer', fontWeight: '500', fontSize: '13px', background: viewType === 'lista' ? '#4e4e50' : 'transparent', color: '#fff' }}
            >
              Lista
            </button>
          </div>
        </div>
        
        <button 
          onClick={() => setModalState({ task: null, columnId: columns[0]?.id })}
          style={{ background: '#ec4899', color: '#fff', border: 'none', padding: '10px 16px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}
        >
          + Novo Pedido
        </button>
      </div>

      {/* SEÇÃO FILTROS: Barras de Filtro Estilo ClickUp */}
      <div style={{ display: 'flex', gap: '15px', marginBottom: '20px', flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ color: '#9ca3af', fontSize: '13px' }}>Filtros:</span>
        <select value={filterVendedor} onChange={(e) => setFilterVendedor(e.target.value)} style={{ background: '#2d2d30', color: '#fff', border: '1px solid #4b5563', padding: '6px', borderRadius: '6px', fontSize: '13px' }}>
          <option value="Todos">Todos vendedores</option>
          {vendedoresDisponiveis.filter(v => v !== 'Todos').map(v => <option key={v} value={v}>{v}</option>)}
        </select>

        <select value={filterSabor} onChange={(e) => setFilterSabor(e.target.value)} style={{ background: '#2d2d30', color: '#fff', border: '1px solid #4b5563', padding: '6px', borderRadius: '6px', fontSize: '13px' }}>
          <option value="Todos">Todos sabores</option>
          {saboresDisponiveis.filter(s => s !== 'Todos').map(s => <option key={s} value={s}>{s}</option>)}
        </select>

        <select value={filterPagamento} onChange={(e) => setFilterPagamento(e.target.value)} style={{ background: '#2d2d30', color: '#fff', border: '1px solid #4b5563', padding: '6px', borderRadius: '6px', fontSize: '13px' }}>
          <option value="Todos">Pagamento: Todos</option>
          <option value="Pago">Pago</option>
          <option value="Pendente">Pendente</option>
        </select>
      </div>

      {/* SEÇÃO INFORMATIVA: Métricas Rápidas */}
      <div style={{ display: 'flex', gap: '30px', background: '#1e1e24', padding: '15px 20px', borderRadius: '8px', marginBottom: '25px', border: '1px solid #2d2d35' }}>
        <div>
          <div style={{ fontSize: '20px', fontWeight: 'bold', color: '#fff' }}>{totalPedidos}</div>
          <div style={{ fontSize: '12px', color: '#9ca3af' }}>Pedidos</div>
        </div>
        <div style={{ borderLeft: '1px solid #374151', paddingLeft: '30px' }}>
          <div style={{ fontSize: '20px', fontWeight: 'bold', color: '#fff' }}>R$ {faturamentoTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>
          <div style={{ fontSize: '12px', color: '#9ca3af' }}>Total</div>
        </div>
        <div style={{ borderLeft: '1px solid #374151', paddingLeft: '30px' }}>
          <div style={{ fontSize: '20px', fontWeight: 'bold', color: '#10b981' }}>{qtdPagos}</div>
          <div style={{ fontSize: '12px', color: '#10b981' }}>Pagos</div>
        </div>
        <div style={{ borderLeft: '1px solid #374151', paddingLeft: '30px' }}>
          <div style={{ fontSize: '20px', fontWeight: 'bold', color: '#ef4444' }}>{qtdPendentes}</div>
          <div style={{ fontSize: '12px', color: '#ef4444' }}>Pendentes</div>
        </div>
      </div>

      {/* RENDERIZAÇÃO 1: MODO QUADRO KANBAN */}
      {viewType === 'quadro' && (
        <div className="board-columns" style={{ display: 'flex', gap: '15px', overflowX: 'auto', alignItems: 'flex-start', paddingBottom: '15px' }}>
          {columns.map((col) => {
            const filteredTasks = filterTasks(col.tasks);
            return (
              <div
                key={col.id}
                onDragOver={(e) => { e.preventDefault(); setDragOverCol(col.id); }}
                onDragLeave={() => setDragOverCol(null)}
                onDrop={(e) => handleDrop(e, col)}
                style={{ 
                  background: dragOverCol === col.id ? '#24242b' : '#18181c', 
                  borderRadius: '10px', 
                  minWidth: '280px', 
                  maxWidth: '280px', 
                  padding: '12px', 
                  boxShadow: '0 4px 6px -1px rgba(0,0,0,0.3)',
                  border: '1px solid #2d2d35'
                }}
              >
                {/* Título da Coluna com Contagem */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', color: '#e5e7eb', fontWeight: '600', fontSize: '14px' }}>
                  <span>{col.name}</span>
                  <span style={{ background: '#2d2d30', padding: '2px 8px', borderRadius: '10px', fontSize: '12px' }}>{filteredTasks.length}</span>
                </div>

                {/* Lista de Pedidos (Cards) */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', minHeight: '150px' }}>
                  {filteredTasks.map((t) => (
                    <div
                      key={t.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/task-id', t.id)}
                      onClick={() => setModalState({ task: t, columnId: col.id })}
                      style={{ background: '#222227', padding: '12px', borderRadius: '8px', border: '1px solid #2d2d35', cursor: 'pointer' }}
                    >
                      <div style={{ fontWeight: 'bold', fontSize: '14px', marginBottom: '6px', color: '#fff' }}>
                        {t.title}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: '#9ca3af' }}>
                        <div>👤 {t.cliente || 'Sem nome'}</div>
                        <div>📦 {t.quantidade || 1}x</div>
                        <div style={{ fontWeight: '600', color: '#f43f5e' }}>💰 R$ {t.valor_total || 0}</div>
                      </div>
                      <div style={{ marginTop: '8px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '11px', background: t.status_pagamento === 'Pago' ? '#059669' : '#b91c1c', color: '#fff', padding: '2px 6px', borderRadius: '4px' }}>
                          {t.status_pagamento || 'Pendente'}
                        </span>
                        {t.sabor && (
                          <span style={{ fontSize: '11px', background: '#374151', color: '#e5e7eb', padding: '2px 6px', borderRadius: '4px' }}>
                            {t.sabor}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* RENDERIZAÇÃO 2: MODO LISTA / TABELA */}
      {viewType === 'lista' && (
        <div style={{ background: '#18181c', borderRadius: '8px', border: '1px solid #2d2d35', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #2d2d35', background: '#1e1e24', color: '#9ca3af' }}>
                <th style={{ padding: '12px' }}>CLIENTE</th>
                <th style={{ padding: '12px' }}>SABOR</th>
                <th style={{ padding: '12px' }}>QTD</th>
                <th style={{ padding: '12px' }}>VALOR TOTAL</th>
                <th style={{ padding: '12px' }}>STATUS PEDIDO</th>
                <th style={{ padding: '12px' }}>PAGAMENTO</th>
                <th style={{ padding: '12px' }}>VENDEDOR</th>
              </tr>
            </thead>
            <tbody>
              {filteredAllTasks.map((t) => (
                <tr 
                  key={t.id} 
                  onClick={() => setModalState({ task: t, columnId: t.column_id })}
                  style={{ borderBottom: '1px solid #2d2d35', cursor: 'pointer', background: 'transparent' }}
                  onMouseEnter={(e) => e.currentTarget.style.background = '#222227'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                >
                  <td style={{ padding: '12px', fontWeight: '500' }}>{t.cliente || t.title}</td>
                  <td style={{ padding: '12px' }}>{t.sabor || '—'}</td>
                  <td style={{ padding: '12px' }}>{t.quantidade || 1}</td>
                  <td style={{ padding: '12px', color: '#ec4899', fontWeight: 'bold' }}>R$ {t.valor_total || 0}</td>
                  <td style={{ padding: '12px' }}>
                    <span style={{ textTransform: 'uppercase', fontSize: '11px', fontWeight: 'bold', color: '#38bdf8' }}>
                      {columns.find(c => c.id === t.column_id)?.name || 'Pendente'}
                    </span>
                  </td>
                  <td style={{ padding: '12px' }}>
                    <span style={{ fontSize: '11px', background: t.status_pagamento === 'Pago' ? 'rgba(16,185,129,0.2)' : 'rgba(239,68,68,0.2)', color: t.status_pagamento === 'Pago' ? '#10b981' : '#ef4444', padding: '4px 8px', borderRadius: '4px', fontWeight: 'bold' }}>
                      {t.status_pagamento || 'Pendente'}
                    </span>
                  </td>
                  <td style={{ padding: '12px', color: '#9ca3af' }}>{t.vendedor || '—'}</td>
                </tr>
              ))}
              {filteredAllTasks.length === 0 && (
                <tr>
                  <td colSpan="7" style={{ padding: '24px', textAlign: 'center', color: '#9ca3af' }}>Nenhum pedido encontrado com os filtros selecionados.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* COMPONENTE DO MODAL (ABRE PARA CRIAR OU EDITAR) */}
      {modalState && (
        <TaskModal
          task={modalState.task}
          columnId={modalState.columnId}
          users={users}
          onClose={() => setModalState(null)}
          onSave={(payload) => {
            if (modalState.task) {
              updateTask(modalState.task.id, payload);
            } else {
              createTask(payload);
            }
          }}
          onDelete={deleteTask}
        />
      )}
    </div>
  );
}
