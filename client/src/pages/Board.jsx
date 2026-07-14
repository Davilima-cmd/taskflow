import { useState, useEffect } from 'react';
import TaskModal from '../components/TaskModal';

export default function Board() {
  const [tasks, setTasks] = useState([]);
  const [columns, setColumns] = useState([]);
  const [users, setUsers] = useState([]);
  
  const [activeTask, setActiveTask] = useState(null); 
  const [isNewOrderOpen, setIsNewOrderOpen] = useState(false); 
  const [selectedColumnId, setSelectedColumnId] = useState(null);

  // Função para carregar os dados iniciais do Quadro
  const loadBoardData = async () => {
    try {
      const resTasks = await fetch('/api/board/tasks', { credentials: 'include' });
      const resCols = await fetch('/api/board/columns', { credentials: 'include' });
      const resUsers = await fetch('/api/users', { credentials: 'include' });

      if (resTasks.ok) setTasks(await resTasks.json());
      if (resCols.ok) setColumns(await resCols.json());
      if (resUsers.ok) setUsers(await resUsers.json());
    } catch (err) {
      console.error('Erro ao buscar dados do quadro:', err);
    }
  };

  useEffect(() => {
    loadBoardData();
  }, []);

  return (
    <div className="board-page-container" style={{ padding: '30px', background: '#13131a', color: '#fff', minHeight: '100vh', display: 'flex', flexDirection: 'column', width: '100%' }}>
      
      {/* Cabeçalho do Quadro */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 'bold' }}>RED'ELICIAS 2027</h1>
        <button 
          onClick={() => { setSelectedColumnId(columns[0]?.id); setIsNewOrderOpen(true); }} 
          style={{ background: '#ec4899', color: '#fff', border: 'none', padding: '10px 20px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}
        >
          + Novo Pedido
        </button>
      </div>

      {/* Quadro Kanban Renderizado */}
      <div style={{ display: 'flex', gap: '20px', flex: 1, alignItems: 'flex-start', overflowX: 'auto', paddingTop: '10px' }}>
        {columns.map(col => (
          <div key={col.id} style={{ background: '#1c1c24', width: '280px', borderRadius: '8px', padding: '15px', minHeight: '500px', border: '1px solid #2d2d35', flexShrink: 0 }}>
            <h3 style={{ marginTop: 0, marginBottom: '15px', color: '#fff', fontSize: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>{col.name}</span>
              <span style={{ background: '#2d2d35', padding: '2px 8px', borderRadius: '12px', fontSize: '11px' }}>
                {tasks.filter(t => t.column_id === col.id).length}
              </span>
            </h3>
            
            {/* Cards de Tarefas/Pedidos */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {tasks.filter(t => t.column_id === col.id).map(task => (
                <div 
                  key={task.id} 
                  onClick={() => setActiveTask(task)}
                  style={{ background: '#22222a', padding: '12px', borderRadius: '6px', border: '1px solid #2d2d35', cursor: 'pointer' }}
                >
                  <div style={{ fontWeight: 'bold', fontSize: '14px' }}>{task.title}</div>
                  <div style={{ fontSize: '12px', color: '#9ca3af', marginTop: '5px' }}>💰 R$ {task.valor_total}</div>
                </div>
              ))}
            </div>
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
