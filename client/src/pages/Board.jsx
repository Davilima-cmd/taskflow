import { useState, useEffect } from 'react';
import ExcelJS from 'exceljs';
import TaskModal from '../components/TaskModal';
import api from '../services/api';

export default function Board() {
  const [board, setBoard] = useState(null);
  const [columns, setColumns] = useState([]);
  const [users, setUsers] = useState([]);
  const [kpis, setKpis] = useState({
    todaySales: 0,
    todayCount: 0,
    monthSales: 0,
    lowStockCount: 0
  });
  
  const [activeTask, setActiveTask] = useState(null); 
  const [isNewOrderOpen, setIsNewOrderOpen] = useState(false); 
  const [selectedColumnId, setSelectedColumnId] = useState(null);
  const [draggedTaskId, setDraggedTaskId] = useState(null);

  // Helper para formatar moeda com segurança
  const formatMoney = (val) => {
    if (val === undefined || val === null || val === '') return '0,00';
    if (typeof val === 'number') return val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const cleaned = String(val).replace(/\./g, '').replace(',', '.').replace(/[^0-9.-]/g, '');
    const parsed = parseFloat(cleaned);
    return isNaN(parsed) ? '0,00' : parsed.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  // Carrega o quadro unificado, usuários e as métricas do Dashboard
  const loadBoardData = async () => {
    try {
      const [resBoard, resUsers, resKpis] = await Promise.all([
        api.get('/board'),
        api.get('/users').catch(() => ({ data: [] })),
        api.get('/dashboard/kpis').catch(() => ({ data: null }))
      ]);

      if (resBoard.data) {
        setBoard(resBoard.data.board);
        setColumns(resBoard.data.columns || []);
      }
      
      if (resUsers.data) {
        setUsers(resUsers.data);
      }

      if (resKpis?.data) {
        setKpis(resKpis.data);
      }
    } catch (err) {
      console.error('❌ Erro ao buscar dados do quadro e KPIs:', err);
    }
  };

  useEffect(() => {
    loadBoardData();
  }, []);

  /* ==========================================
     📊 LÓGICA DE EXPORTAÇÃO PARA EXCEL (EXCELJS)
     ========================================== */
  const handleExportToExcel = async () => {
    const allOrders = [];

    columns.forEach(col => {
      (col.tasks || []).forEach(task => {
        allOrders.push({
          title: task.title || '',
          status: col.name || '',
          cliente: task.cliente || '',
          sabor: task.sabor || '',
          tamanho: task.tamanho || '',
          tipo_casca: task.tipo_casca || '',
          qtd_casca: task.qtd_casca || 1,
          quantidade: task.quantidade || 1,
          valor_unitario: formatMoney(task.valor_unitario),
          valor_total: formatMoney(task.valor_total),
          forma_pagamento: task.forma_pagamento || '',
          status_pagamento: task.status_pagamento || '',
          vendedor: task.vendedor || '',
          due_date: task.due_date ? new Date(task.due_date).toLocaleDateString('pt-BR') : ''
        });
      });
    });

    if (allOrders.length === 0) {
      alert('Nenhum pedido encontrado para exportar.');
      return;
    }

    // Criação da planilha com ExcelJS
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Pedidos');

    worksheet.columns = [
      { header: 'Código / Título', key: 'title', width: 25 },
      { header: 'Status / Coluna', key: 'status', width: 18 },
      { header: 'Cliente', key: 'cliente', width: 20 },
      { header: 'Sabor', key: 'sabor', width: 18 },
      { header: 'Tamanho', key: 'tamanho', width: 12 },
      { header: 'Tipo de Casca', key: 'tipo_casca', width: 15 },
      { header: 'Qtd. Cascas', key: 'qtd_casca', width: 12 },
      { header: 'Quantidade', key: 'quantidade', width: 12 },
      { header: 'Valor Unitário (R$)', key: 'valor_unitario', width: 18 },
      { header: 'Valor Total (R$)', key: 'valor_total', width: 18 },
      { header: 'Forma de Pagamento', key: 'forma_pagamento', width: 18 },
      { header: 'Status Pagamento', key: 'status_pagamento', width: 16 },
      { header: 'Vendedor', key: 'vendedor', width: 18 },
      { header: 'Data de Entrega', key: 'due_date', width: 15 }
    ];

    worksheet.addRows(allOrders);

    // Estiliza o cabeçalho
    worksheet.getRow(1).font = { bold: true };

    // Gera o arquivo e força o download
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    const today = new Date().toISOString().split('T')[0];

    a.href = url;
    a.download = `Relatorio_Pedidos_${today}.xlsx`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  /* ==========================================
     🚀 LÓGICA DE DRAG & DROP
     ========================================== */
  const handleDragStart = (e, taskId) => {
    setDraggedTaskId(taskId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = async (e, targetColumnId) => {
    e.preventDefault();
    if (!draggedTaskId) return;

    let originColumnId = null;
    let taskToMove = null;

    columns.forEach(col => {
      const found = col.tasks?.find(t => t.id === draggedTaskId);
      if (found) {
        originColumnId = col.id;
        taskToMove = found;
      }
    });

    if (originColumnId === targetColumnId || !taskToMove) {
      setDraggedTaskId(null);
      return;
    }

    // Atualização Visual Otimista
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

    const taskIdToMove = draggedTaskId;
    setDraggedTaskId(null);

    // Envia a movimentação ao backend e atualiza as métricas
    try {
      await api.put(`/board/tasks/${taskIdToMove}/move`, { column_id: targetColumnId });
      loadBoardData(); // Sincroniza KPIs e baixas de estoque
    } catch (err) {
      console.error('❌ Erro ao salvar movimento:', err);
      loadBoardData();
    }
  };

  return (
    <div className="board-page-container" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* Cabeçalho do Quadro */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 className="page-title" style={{ fontSize: '24px', fontWeight: 'bold', margin: 0 }}>
            {board?.name || "Red'elicias ERP"}
          </h1>
          <p className="page-subtitle" style={{ opacity: 0.7, margin: '4px 0 0 0' }}>
            Acompanhamento de pedidos e produção em tempo real
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button
            onClick={handleExportToExcel}
            className="btn"
            style={{ 
              backgroundColor: '#059669', 
              color: '#fff',
              border: 'none',
              padding: '10px 16px',
              borderRadius: '8px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontWeight: '600'
            }}
          >
            📊 Exportar Excel
          </button>

          <button 
            className="btn"
            style={{
              backgroundColor: '#e11d48',
              color: '#fff',
              border: 'none',
              padding: '10px 16px',
              borderRadius: '8px',
              cursor: 'pointer',
              fontWeight: '600'
            }}
            onClick={() => { 
              setSelectedColumnId(columns[0]?.id); 
              setIsNewOrderOpen(true); 
            }} 
          >
            + Novo Pedido
          </button>
        </div>
      </div>

      {/* 📊 PAINEL DE KPIS GERENCIAIS */}
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', 
        gap: '16px' 
      }}>
        {/* KPI 1: Faturamento Hoje */}
        <div style={{
          background: 'rgba(255, 255, 255, 0.03)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '12px',
          padding: '16px',
          backdropFilter: 'blur(10px)'
        }}>
          <span style={{ fontSize: '12px', opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Faturamento Hoje
          </span>
          <h3 style={{ fontSize: '22px', fontWeight: 'bold', margin: '8px 0 0 0', color: '#10b981' }}>
            R$ {formatMoney(kpis.todaySales)}
          </h3>
          <span style={{ fontSize: '11px', opacity: 0.5 }}>{kpis.todayCount || 0} pedidos hoje</span>
        </div>

        {/* KPI 2: Faturamento Mês */}
        <div style={{
          background: 'rgba(255, 255, 255, 0.03)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '12px',
          padding: '16px',
          backdropFilter: 'blur(10px)'
        }}>
          <span style={{ fontSize: '12px', opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Faturamento Mês
          </span>
          <h3 style={{ fontSize: '22px', fontWeight: 'bold', margin: '8px 0 0 0', color: '#3b82f6' }}>
            R$ {formatMoney(kpis.monthSales)}
          </h3>
          <span style={{ fontSize: '11px', opacity: 0.5 }}>Acumulado do mês corrente</span>
        </div>

        {/* KPI 3: Pedidos em Produção */}
        <div style={{
          background: 'rgba(255, 255, 255, 0.03)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '12px',
          padding: '16px',
          backdropFilter: 'blur(10px)'
        }}>
          <span style={{ fontSize: '12px', opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Total de Pedidos
          </span>
          <h3 style={{ fontSize: '22px', fontWeight: 'bold', margin: '8px 0 0 0', color: '#f59e0b' }}>
            {columns.reduce((acc, col) => acc + (col.tasks?.length || 0), 0)}
          </h3>
          <span style={{ fontSize: '11px', opacity: 0.5 }}>No quadro Kanban</span>
        </div>

        {/* KPI 4: Alerta de Estoque Crítico */}
        <div style={{
          background: kpis.lowStockCount > 0 ? 'rgba(239, 68, 68, 0.1)' : 'rgba(255, 255, 255, 0.03)',
          border: kpis.lowStockCount > 0 ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '12px',
          padding: '16px',
          backdropFilter: 'blur(10px)'
        }}>
          <span style={{ fontSize: '12px', opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Estoque Crítico
          </span>
          <h3 style={{ fontSize: '22px', fontWeight: 'bold', margin: '8px 0 0 0', color: kpis.lowStockCount > 0 ? '#ef4444' : '#10b981' }}>
            {kpis.lowStockCount || 0} Itens
          </h3>
          <span style={{ fontSize: '11px', opacity: 0.5 }}>Abaixo do estoque mínimo</span>
        </div>
      </div>

      {/* Quadro Kanban Renderizado */}
      <div className="board-columns" style={{ display: 'flex', gap: '16px', overflowX: 'auto', paddingBottom: '16px' }}>
        {columns.map(col => (
          <div 
            key={col.id} 
            className="board-column"
            onDragOver={handleDragOver}
            onDrop={(e) => handleDrop(e, col.id)}
            style={{
              flex: '0 0 300px',
              background: 'rgba(255, 255, 255, 0.02)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
              borderRadius: '12px',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              maxHeight: 'calc(100vh - 280px)'
            }}
          >
            <h3 className="board-column-header" style={{ 
              display: 'flex', 
              justify: 'space-between', 
              alignItems: 'center', 
              fontSize: '15px', 
              margin: '0 0 16px 0' 
            }}>
              <span>{col.name}</span>
              <span className="column-count" style={{
                background: 'rgba(255, 255, 255, 0.1)',
                padding: '2px 8px',
                borderRadius: '12px',
                fontSize: '12px'
              }}>
                {col.tasks?.length || 0}
              </span>
            </h3>
            
            {/* Cards de Tarefas/Pedidos */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', overflowY: 'auto', flex: 1, paddingRight: '4px' }}>
              {(col.tasks || []).map(task => {
                const totalSubtasks = task.subtasks?.length || 0;
                const completedSubtasks = task.subtasks?.filter(st => st.is_completed).length || 0;

                return (
                  <div 
                    key={task.id} 
                    draggable
                    onDragStart={(e) => handleDragStart(e, task.id)}
                    className="task-card"
                    style={{ 
                      cursor: 'grab',
                      background: 'rgba(255, 255, 255, 0.04)',
                      border: '1px solid rgba(255, 255, 255, 0.08)',
                      borderRadius: '8px',
                      padding: '12px',
                      transition: 'transform 0.2s, background 0.2s'
                    }}
                    onClick={() => setActiveTask(task)}
                  >
                    <div className="task-title" style={{ fontWeight: '600', fontSize: '14px', marginBottom: '6px' }}>
                      {task.title}
                    </div>
                    
                    {/* Progresso das subtarefas */}
                    {totalSubtasks > 0 && (
                      <div style={{ 
                        fontSize: '11px', 
                        marginBottom: '8px', 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '6px' 
                      }}>
                        <span style={{ 
                          background: completedSubtasks === totalSubtasks ? '#10b981' : 'rgba(255,255,255,0.1)', 
                          color: completedSubtasks === totalSubtasks ? '#fff' : 'inherit',
                          padding: '2px 6px',
                          borderRadius: '4px',
                          fontSize: '10px',
                          fontWeight: '600'
                        }}>
                          {completedSubtasks}/{totalSubtasks} Checklists
                        </span>
                      </div>
                    )}

                    <div className="task-meta" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', marginTop: '8px' }}>
                      <span className={`priority-pill priority-${task.priority || 'normal'}`} style={{
                        padding: '2px 6px',
                        borderRadius: '4px',
                        fontSize: '10px',
                        textTransform: 'uppercase',
                        fontWeight: 'bold',
                        background: task.priority === 'high' ? 'rgba(239, 68, 68, 0.2)' : 'rgba(59, 130, 246, 0.2)',
                        color: task.priority === 'high' ? '#ef4444' : '#3b82f6'
                      }}>
                        {task.priority || 'normal'}
                      </span>
                      <span className="due-date" style={{ fontWeight: '600', color: '#10b981' }}>
                        💰 R$ {formatMoney(task.valor_total)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Botão rápido no rodapé da coluna */}
            <button 
              className="add-task-btn"
              style={{
                marginTop: '12px',
                background: 'transparent',
                border: '1px dashed rgba(255, 255, 255, 0.2)',
                color: 'inherit',
                borderRadius: '8px',
                padding: '8px',
                cursor: 'pointer',
                fontSize: '13px',
                width: '100%'
              }}
              onClick={() => { 
                setSelectedColumnId(col.id); 
                setIsNewOrderOpen(true); 
              }}
            >
              + Adicionar pedido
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
