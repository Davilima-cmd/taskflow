import { useState, useEffect } from 'react';
import TaskModal from '../components/TaskModal';

export default function Board() {
  const [board, setBoard] = useState(null);
  const [columns, setColumns] = useState([]);
  const [users, setUsers] = useState([]);
  
  const [activeTask, setActiveTask] = useState(null); 
  const [isNewOrderOpen, setIsNewOrderOpen] = useState(false); 
  const [selectedColumnId, setSelectedColumnId] = useState(null);

  // Carrega o quadro unificado (com colunas, tarefas e subtarefas inclusas) e usuários
  const loadBoardData = async () => {
    try {
      // Consome a rota principal otimizada
      const resBoard = await fetch('/api/board', { credentials: 'include' });
      const resUsers = await fetch('/api/users', { credentials: 'include' });

      if (resBoard.ok) {
        const data = await resBoard.json();
        setBoard(data.board);
        setColumns(data.columns || []);
      }
      
      if (resUsers.ok) {
        setUsers(await resUsers.json());
      }
    } catch (err) {
      console.error('❌ Erro ao buscar dados do quadro:', err);
    }
  };

  useEffect(() => {
    loadBoardData();
  }, []);

  return (
    <div className="board-page-container">
      
      {/* Cabeçalho do Quadro estilo ClickUp */}
      <div className="page-header">
        <div>
          <h1 className="page-title">{board?.name || "Carregando..."}</h1>
          <p className="page-subtitle">Acompanhamento de pedidos em tempo real</p>
        </div>
        <button 
          className="btn"
          onClick={() => { 
            setSelectedColumnId(columns[0]?.id); 
            setIsNewOrderOpen(true); 
          }} 
        >
          <span>+</span> Novo Pedido
        </button>
      </div>

      {/* Quadro Kanban Renderizado */}
      <div className="board-columns">
        {columns.map(col => (
          <div key={col.id} className="board-column">
            <h3 className="board-column-header">
              <span>{col.name}</span>
              <span className="column-count">
                {col.tasks?.length || 0}
              </span>
            </h3>
            
            {/* Cards de Tarefas/Pedidos */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', overflowY: 'auto' }}>
              {(col.tasks || []).map(task => {
                // Cálculo de progresso de subtarefas (Estilo ClickUp)
                const totalSubtasks = task.subtasks?.length || 0;
                const completedSubtasks = task.subtasks?.filter(st => st.is_completed).length || 0;

                return (
                  <div 
                    key={task.id} 
                    className="task-card"
                    onClick={() => setActiveTask(task)}
                  >
                    <div className="task-title">{task.title}</div>
                    
                    {/* Exibe o progresso das subtarefas se houver alguma */}
                    {totalSubtasks > 0 && (
                      <div style={{ 
                        fontSize: '11px', 
                        color: 'var(--ink-soft)', 
                        marginBottom: '8px', 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '6px' 
                      }}>
                        <span style={{ 
                          background: completedSubtasks === totalSubtasks ? 'var(--success)' : '#e2e8f0', 
                          color: completedSubtasks === totalSubtasks ? '#fff' : 'var(--ink-soft)',
                          padding: '2px 6px',
                          borderRadius: '4px',
                          fontSize: '10px',
                          fontWeight: '600'
                        }}>
                          {completedSubtasks}/{totalSubtasks} Checklists
                        </span>
                      </div>
                    )}

                    <div className="task-meta">
                      <span className={`priority-pill priority-${task.priority || 'normal'}`}>
                        {task.priority || 'normal'}
                      </span>
                      <span className="due-date">💰 R$ {parseFloat(task.valor_total).toFixed(2)}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Botão rápido no rodapé da coluna */}
            <button 
              className="add-task-btn"
              onClick={() => { 
                setSelectedColumnId(col.id); 
                setIsNewOrderOpen(true); 
              }}
            >
              + Adicionar tarefa
            </button>
          </div>
        ))}
      </div>

      {/* RENDERIZAÇÃO CONDICIONAL DOS MODAIS */}
      {isNewOrderOpen && (
        <TaskModal 
          columnId={selectedColumnId} 
          users={users} 
          onClose={() => setIsNewOrderOpen(false)} 
          onSave={() => {
            setIsNewOrderOpen(false);
            loadBoardData();
          }}
        />
      )}

      {activeTask && (
        <TaskModal 
          task={activeTask} 
          columnId={activeTask.column_id} 
          users={users} 
          onClose={() => setActiveTask(null)} 
          onSave={() => {
            setActiveTask(null);
            loadBoardData();
          }}
        />
      )}

    </div>
  );
}
