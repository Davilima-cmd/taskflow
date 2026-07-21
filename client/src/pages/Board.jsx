import { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import TaskModal from '../components/TaskModal';

export default function Board() {
  const [board, setBoard] = useState(null);
  const [columns, setColumns] = useState([]);
  const [users, setUsers] = useState([]);
  
  const [activeTask, setActiveTask] = useState(null); 
  const [isNewOrderOpen, setIsNewOrderOpen] = useState(false); 
  const [selectedColumnId, setSelectedColumnId] = useState(null);
  
  // Estado para controlar a tarefa sendo arrastada
  const [draggedTaskId, setDraggedTaskId] = useState(null);

  // Carrega o quadro unificado (com colunas, tarefas e subtarefas inclusas) e usuários
  const loadBoardData = async () => {
    try {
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

  /* ==========================================
     📊 LÓGICA DE EXPORTAÇÃO PARA EXCEL
     ========================================== */
  const handleExportToExcel = () => {
    const allOrders = [];

    // Percorre todas as colunas e tarefas extraindo os dados dos pedidos
    columns.forEach(col => {
      (col.tasks || []).forEach(task => {
        allOrders.push({
          "Código / Título": task.title || '',
          "Status / Coluna": col.name || '',
          "Cliente": task.cliente || '',
          "Sabor": task.sabor || '',
          "Tamanho": task.tamanho || '',
          "Tipo de Casca": task.tipo_casca || '',
          "Qtd. Cascas": task.qtd_casca || 1,
          "Quantidade": task.quantidade || 1,
          "Valor Unitário (R$)": task.valor_unitario ? Number(task.valor_unitario).toFixed(2) : '0.00',
          "Valor Total (R$)": task.valor_total ? Number(task.valor_total).toFixed(2) : '0.00',
          "Forma de Pagamento": task.forma_pagamento || '',
          "Status Pagamento": task.status_pagamento || '',
          "Vendedor": task.vendedor || '',
          "Data de Entrega": task.due_date ? new Date(task.due_date).toLocaleDateString('pt-BR') : ''
        });
      });
    });

    if (allOrders.length === 0) {
      alert('Nenhum pedido encontrado para exportar.');
      return;
    }

    // Cria a planilha a partir dos dados do JSON
    const worksheet = XLSX.utils.json_to_sheet(allOrders);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Pedidos");

    // Gera o nome do arquivo com a data de hoje
    const today = new Date().toISOString().split('T')[0];
    const fileName = `Relatorio_Pedidos_${today}.xlsx`;

    // Dispara o download da planilha no navegador
    XLSX.writeFile(workbook, fileName);
  };

  /* ==========================================
     🚀 LÓGICA DE DRAG & DROP (HTML5 NATIVO)
     ========================================== */

  // 1. Quando começa a arrastar o card
  const handleDragStart = (e, taskId) => {
    setDraggedTaskId(taskId);
    e.dataTransfer.effectAllowed = 'move';
  };

  // 2. Permite soltar o item na coluna
  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  // 3. Quando o card é solto na nova coluna
  const handleDrop = async (e, targetColumnId) => {
    e.preventDefault();
    if (!draggedTaskId) return;

    // Localiza a coluna de origem e a tarefa
    let originColumnId = null;
    let taskToMove = null;

    columns.forEach(col => {
      const found = col.tasks?.find(t => t.id === draggedTaskId);
      if (found) {
        originColumnId = col.id;
        taskToMove = found;
      }
    });

    // Se soltou na mesma coluna, não faz nada
    if (originColumnId === targetColumnId || !taskToMove) {
      setDraggedTaskId(null);
      return;
    }

    // Atualização Visual Otimista (Muda no front imediatamente)
    setColumns(prevColumns =>
      prevColumns.map(col => {
        if (col.id === originColumnId) {
          return {
            ...col,
            tasks: col.tasks.filter(t => t.id !== draggedTaskId)
          };
        }
        if (col.id === targetColumnId) {
          return {
            ...col,
            tasks: [...(col.tasks || []), { ...taskToMove, column_id: targetColumnId }]
          };
        }
        return col;
      })
    );

    setDraggedTaskId(null);

    // Envia a mudança para o banco no Render
    try {
      const res = await fetch(`/api/board/tasks/${draggedTaskId}/move`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ column_id: targetColumnId })
      });

      if (!res.ok) {
        throw new Error('Falha ao mover tarefa no servidor.');
      }
    } catch (err) {
      console.error('❌ Erro ao salvar movimento:', err);
      // Reverte e sincroniza caso falhe a rede
      loadBoardData();
    }
  };

  return (
    <div className="board-page-container">
      
      {/* Cabeçalho do Quadro estilo ClickUp */}
      <div className="page-header">
        <div>
          <h1 className="page-title">{board?.name || "Carregando..."}</h1>
          <p className="page-subtitle">Acompanhamento de pedidos em tempo real</p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          {/* Botão de Exportar para Excel */}
          <button
            onClick={handleExportToExcel}
            className="btn"
            style={{ 
              backgroundColor: '#059669', 
              borderColor: '#059669',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            📊 Exportar para Excel
          </button>

          {/* Botão de Criar Novo Pedido */}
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
      </div>

      {/* Quadro Kanban Renderizado */}
      <div className="board-columns">
        {columns.map(col => (
          <div 
            key={col.id} 
            className="board-column"
            onDragOver={handleDragOver}
            onDrop={(e) => handleDrop(e, col.id)}
          >
            <h3 className="board-column-header">
              <span>{col.name}</span>
              <span className="column-count">
                {col.tasks?.length || 0}
              </span>
            </h3>
            
            {/* Cards de Tarefas/Pedidos */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', overflowY: 'auto', minHeight: '100px' }}>
              {(col.tasks || []).map(task => {
                const totalSubtasks = task.subtasks?.length || 0;
                const completedSubtasks = task.subtasks?.filter(st => st.is_completed).length || 0;

                return (
                  <div 
                    key={task.id} 
                    draggable
                    onDragStart={(e) => handleDragStart(e, task.id)}
                    className="task-card"
                    style={{ cursor: 'grab' }}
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
                      <span className="due-date">💰 R$ {parseFloat(task.valor_total || 0).toFixed(2)}</span>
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
