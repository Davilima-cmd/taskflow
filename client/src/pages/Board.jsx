import { useState, useEffect } from 'react';
// Importe o modal de produtos que criamos no Passo 2
import ProductsModal from '../components/ProductsModal'; 
// Importe também o seu TaskModal ajustado
import TaskModal from '../components/TaskModal'; 

export default function Board() {
  // ... seus outros estados (tasks, columns, users, etc) ...
  const [tasks, setTasks] = useState([]);
  const [columns, setColumns] = useState([]);
  const [users, setUsers] = useState([]);
  
  // Controle de exibição dos Modais
  const [showProductsModal, setShowProductsModal] = useState(false);
  const [activeTask, setActiveTask] = useState(null); // Para editar pedido
  const [isNewOrderOpen, setIsNewOrderOpen] = useState(false); // Para novo pedido
  const [selectedColumnId, setSelectedColumnId] = useState(null);

  // Exemplo de função para carregar dados (mantenha as suas originais se já estiverem funcionando)
  useEffect(() => {
    // Carregar colunas, tarefas e usuários...
  }, []);

  return (
    <div className="board-container" style={{ display: 'flex', height: '100vh', background: '#13131a', color: '#fff' }}>
      
      {/* MENU LATERAL ESQUERDO */}
      <aside style={{ width: '240px', background: '#1c1c24', padding: '20px', borderRight: '1px solid #2d2d35', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: '20px', fontWeight: 'bold', marginBottom: '30px', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
            🍫 RED'ELICIAS
          </div>
          
          <nav style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            <a href="#quadro" style={{ color: '#fff', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '10px' }}>
              📁 Quadro
            </a>
            <a href="#tarefas" style={{ color: '#fff', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '10px' }}>
              ✅ Tarefas
            </a>
            <a href="#docs" style={{ color: '#fff', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '10px' }}>
              📄 Docs
            </a>
            <a href="#chat" style={{ color: '#fff', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '10px' }}>
              💬 Chat
            </a>
            
            {/* LINK DE PRODUTOS CORRIGIDO E ATIVO */}
            <button 
              onClick={() => setShowProductsModal(true)} 
              style={{ 
                background: 'none', 
                border: 'none', 
                color: '#ef4444', 
                textAlign: 'left', 
                padding: 0, 
                fontSize: '16px', 
                cursor: 'pointer', 
                display: 'flex', 
                alignItems: 'center', 
                gap: '10px',
                fontWeight: 'bold' 
              }}
            >
              produtos
            </button>
          </nav>
        </div>

        {/* Rodapé do Usuário */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #2d2d35', paddingTop: '15px' }}>
          <span>Davi</span>
          <a href="#sair" style={{ color: '#9ca3af', textDecoration: 'none', fontSize: '12px' }}>Sair</a>
        </div>
      </aside>

      {/* CONTEÚDO PRINCIPAL (QUADRO KANBAN) */}
      <main style={{ flex: 1, padding: '30px', overflowX: 'auto', display: 'flex', flexDirection: 'column' }}>
        
        {/* Cabeçalho do Quadro */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h1 style={{ margin: 0 }}>RED'ELICIAS 2027</h1>
          <button 
            onClick={() => { setSelectedColumnId(columns[0]?.id); setIsNewOrderOpen(true); }} 
            style={{ background: '#ec4899', color: '#fff', border: 'none', padding: '10px 20px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}
          >
            + Novo Pedido
          </button>
        </div>

        {/* Quadro Kanban Renderizado */}
        <div style={{ display: 'flex', gap: '20px', flex: 1, alignItems: 'flex-start' }}>
          {columns.map(col => (
            <div key={col.id} style={{ background: '#1c1c24', width: '280px', borderRadius: '8px', padding: '15px', minHeight: '500px', border: '1px solid #2d2d35' }}>
              <h3 style={{ marginTop: 0, marginBottom: '15px', color: '#fff', fontSize: '14px', display: 'flex', justifyContent: 'space-between' }}>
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

      </main>

      {/* RENDERIZAÇÃO CONDICIONAL DOS MODAIS (Sem quebras de tags) */}
      
      {/* 1. Modal de Novo Pedido */}
      {isNewOrderOpen && (
        <TaskModal 
          columnId={selectedColumnId} 
          users={users} 
          onClose={() => setIsNewOrderOpen(false)} 
          onSave={(newOrder) => {
            // Lógica para salvar nova tarefa...
            setIsNewOrderOpen(false);
          }}
        />
      )}

      {/* 2. Modal de Editar Pedido */}
      {activeTask && (
        <TaskModal 
          task={activeTask} 
          columnId={activeTask.column_id} 
          users={users} 
          onClose={() => setActiveTask(null)} 
          onSave={(updatedOrder) => {
            // Lógica para atualizar tarefa...
            setActiveTask(null);
          }}
          onDelete={(id) => {
            // Lógica para deletar tarefa...
            setActiveTask(null);
          }}
        />
      )}

      {/* 3. MODAL DE GERENCIAMENTO DE PRODUTOS */}
      {showProductsModal && (
        <ProductsModal onClose={() => setShowProductsModal(false)} />
      )}

    </div> // Fechamento correto da Div principal que estava faltando!
  );
}
