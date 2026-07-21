import { useState, useEffect } from 'react';

export default function TaskModal({ task, columnId, users, onClose, onSave }) {
  // Estados para o Pedido Principal
  const [title, setTitle] = useState(task ? task.title : '');
  const [description, setDescription] = useState(task ? task.description : '');
  const [assigneeId, setAssigneeId] = useState(task ? (task.assignee_id || '') : '');
  const [valorTotal, setValorTotal] = useState(task ? task.valor_total : '');
  const [priority, setPriority] = useState(task ? (task.priority || 'normal') : 'normal');

  // Estado para controle de exclusão
  const [isDeleting, setIsDeleting] = useState(false);

  // Estados para as Subtarefas (Checklists estilo ClickUp)
  const [subtasks, setSubtasks] = useState(task?.subtasks || []);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');

  // Estado para o Feed de Atividades
  const [activities, setActivities] = useState([]);

  // Estados para os Produtos Cadastrados (Autopreenchimento)
  const [products, setProducts] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState('');
  const [selectedCasca, setSelectedCasca] = useState(1);

  // Carrega os dados iniciais do modal (Produtos e Atividades)
  useEffect(() => {
    const fetchData = async () => {
      try {
        // Carrega produtos cadastrados
        const resProds = await fetch('/api/board/products', { credentials: 'include' });
        if (resProds.ok) {
          const data = await resProds.json();
          setProducts(data || []);
        }

        // Se for edição de tarefa existente, carrega as atividades/histórico
        if (task?.id) {
          const resAct = await fetch(`/api/board/tasks/${task.id}/activities`, { credentials: 'include' });
          if (resAct.ok) {
            setActivities(await resAct.json());
          }
        }
      } catch (err) {
        console.error('❌ Erro no carregamento de dados do modal:', err);
      }
    };
    fetchData();
  }, [task]);

  // Seletor inteligente de sabor do produto
  const handleProductChange = (productId) => {
    setSelectedProduct(productId);
    const prod = products.find(p => p.id === Number(productId));
    if (prod) {
      setTitle(prod.name);
      setValorTotal(prod.price);
      setSelectedCasca(prod.cascas);
    }
  };

  // Salvar a Tarefa Principal
  const handleSubmit = async (e) => {
    e.preventDefault();

    const bodyData = {
      title,
      description,
      column_id: columnId,
      assignee_id: assigneeId ? Number(assigneeId) : null,
      valor_total: Number(valorTotal) || 0,
      priority
    };

    const url = task ? `/api/board/tasks/${task.id}` : '/api/board/tasks';
    const method = task ? 'PUT' : 'POST';

    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyData),
        credentials: 'include'
      });

      if (res.ok) {
        onSave();
      } else {
        alert('Erro ao salvar o pedido');
      }
    } catch (err) {
      console.error('Erro ao submeter pedido:', err);
    }
  };

  /* ==========================================================================
     🗑️ EXCLUSÃO DE PEDIDO
     ========================================================================== */
  const handleDeleteTask = async () => {
    if (!task?.id) return;

    const confirmDelete = window.confirm(
      `Tem certeza que deseja excluir o pedido "${task.title}"? Esta ação não pode ser desfeita.`
    );

    if (!confirmDelete) return;

    setIsDeleting(true);

    try {
      const res = await fetch(`/api/board/tasks/${task.id}`, {
        method: 'DELETE',
        credentials: 'include'
      });

      if (res.ok) {
        onSave(); // Recarrega o quadro e fecha o modal
      } else {
        alert('Erro ao excluir o pedido. Tente novamente.');
      }
    } catch (err) {
      console.error('❌ Erro ao excluir pedido:', err);
      alert('Erro de conexão ao excluir o pedido.');
    } finally {
      setIsDeleting(false);
    }
  };

  /* ==========================================================================
     ⚙️ FUNÇÕES DE SUBTAREFAS (CLICKUP CHECKLIST)
     ========================================================================== */
  
  const handleAddSubtask = async (e) => {
    e.preventDefault();
    if (!newSubtaskTitle.trim() || !task?.id) return;

    try {
      const res = await fetch(`/api/board/tasks/${task.id}/subtasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: newSubtaskTitle }),
        credentials: 'include'
      });

      if (res.ok) {
        const newSub = await res.json();
        setSubtasks([...subtasks, newSub]);
        setNewSubtaskTitle('');
        
        // Atualiza atividades localmente para feedback instantâneo
        const resAct = await fetch(`/api/board/tasks/${task.id}/activities`, { credentials: 'include' });
        if (resAct.ok) setActivities(await resAct.json());
      }
    } catch (err) {
      console.error('Erro ao adicionar subtarefa:', err);
    }
  };

  const handleToggleSubtask = async (subtaskId, isCompleted) => {
    try {
      const res = await fetch(`/api/board/subtasks/${subtaskId}/toggle`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_completed: !isCompleted }),
        credentials: 'include'
      });

      if (res.ok) {
        setSubtasks(subtasks.map(st => st.id === subtaskId ? { ...st, is_completed: !isCompleted } : st));
        
        const resAct = await fetch(`/api/board/tasks/${task.id}/activities`, { credentials: 'include' });
        if (resAct.ok) setActivities(await resAct.json());
      }
    } catch (err) {
      console.error('Erro ao alternar subtarefa:', err);
    }
  };

  const handleDeleteSubtask = async (subtaskId) => {
    try {
      const res = await fetch(`/api/board/subtasks/${subtaskId}`, {
        method: 'DELETE',
        credentials: 'include'
      });

      if (res.ok) {
        setSubtasks(subtasks.filter(st => st.id !== subtaskId));
        
        const resAct = await fetch(`/api/board/tasks/${task.id}/activities`, { credentials: 'include' });
        if (resAct.ok) setActivities(await resAct.json());
      }
    } catch (err) {
      console.error('Erro ao deletar subtarefa:', err);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal" style={{ width: task ? '850px' : '500px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        
        {/* Cabeçalho */}
        <div className="modal-title-row">
          <h2>{task ? '📝 Detalhes do Pedido' : '🛍️ Novo Pedido'}</h2>
          <button onClick={onClose} className="icon-btn">✕</button>
        </div>

        {/* Layout do Modal */}
        <div style={{ display: 'flex', gap: '24px', overflow: 'hidden' }}>
          
          {/* Formulário Principal (Esquerda) */}
          <form onSubmit={handleSubmit} style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '14px' }}>
            
            {!task && (
              <div className="field">
                <label>Selecionar Produto Base</label>
                <select value={selectedProduct} onChange={(e) => handleProductChange(e.target.value)}>
                  <option value="">-- Escolha um produto ou digite manualmente abaixo --</option>
                  {products.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} (R$ {Number(p.price).toFixed(2)} - {p.cascas} {p.cascas === 1 ? 'Casca' : 'Cascas'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="field">
              <label>Título do Pedido ou Cliente</label>
              <input required type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex: Kinder Bueno - Cliente Maria" />
            </div>

            <div className="field-row">
              <div className="field">
                <label>Valor Total (R$)</label>
                <input required type="number" step="0.01" value={valorTotal} onChange={(e) => setValorTotal(e.target.value)} />
              </div>
              <div className="field">
                <label>Prioridade</label>
                <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                  <option value="low">Baixa</option>
                  <option value="normal">Normal</option>
                  <option value="high">Alta</option>
                  <option value="urgent">Urgente</option>
                </select>
              </div>
            </div>

            <div className="field">
              <label>Atribuir a</label>
              <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
                <option value="">Sem atribuição</option>
                {users.map(u => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Descrição e Observações</label>
              <textarea rows="4" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Detalhes, adicionais, observações de entrega..." style={{ resize: 'none' }}></textarea>
            </div>

            {/* Ações / Botões do Rodapé */}
            <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
              <button type="submit" className="btn" style={{ flex: 1, padding: '12px' }}>
                {task ? 'Salvar Alterações' : 'Criar Pedido'}
              </button>

              {/* Botão de Excluir exclusivo do modo edição */}
              {task?.id && (
                <button
                  type="button"
                  onClick={handleDeleteTask}
                  disabled={isDeleting}
                  style={{
                    backgroundColor: '#ef4444',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '0 16px',
                    fontWeight: '600',
                    fontSize: '13px',
                    cursor: isDeleting ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    opacity: isDeleting ? 0.7 : 1
                  }}
                >
                  🗑️ {isDeleting ? 'Excluindo...' : 'Excluir'}
                </button>
              )}
            </div>

          </form>

          {/* Painel ClickUp de Subtarefas e Atividades (Direita - Apenas modo Edição) */}
          {task && (
            <div style={{ width: '340px', borderLeft: '1px solid var(--line)', paddingLeft: '24px', display: 'flex', flexDirection: 'column', gap: '20px', maxHeight: '550px', overflowY: 'auto' }}>
              
              {/* Seção Checklist/Subtarefas */}
              <div>
                <h4 style={{ margin: '0 0 10px', fontSize: '13px', fontWeight: '700', color: 'var(--ink-soft)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Checklist de Produção
                </h4>
                
                {/* Lista de Subtarefas */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px' }}>
                  {subtasks.map(st => (
                    <div key={st.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '6px 8px', background: '#f8fafc', borderRadius: '6px', border: '1px solid var(--line)' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', flex: 1, textDecoration: st.is_completed ? 'line-through' : 'none', color: st.is_completed ? 'var(--ink-soft)' : 'var(--ink)' }}>
                        <input 
                          type="checkbox" 
                          checked={st.is_completed} 
                          onChange={() => handleToggleSubtask(st.id, st.is_completed)} 
                          style={{ width: 'auto', cursor: 'pointer' }}
                        />
                        {st.title}
                      </label>
                      <button onClick={() => handleDeleteSubtask(st.id)} style={{ background: 'none', border: 'none', color: 'var(--danger)', fontSize: '12px', opacity: 0.7 }} title="Remover item">✕</button>
                    </div>
                  ))}
                  {subtasks.length === 0 && (
                    <p style={{ fontSize: '12.5px', color: 'var(--ink-soft)', margin: '4px 0 10px' }}>Nenhum item de checklist criado.</p>
                  )}
                </div>

                {/* Adicionar Subtarefa */}
                <form onSubmit={handleAddSubtask} style={{ display: 'flex', gap: '6px' }}>
                  <input 
                    type="text" 
                    placeholder="Novo checklist (ex: Separar embalagem)" 
                    value={newSubtaskTitle} 
                    onChange={(e) => setNewSubtaskTitle(e.target.value)}
                    style={{ flex: 1, padding: '6px 10px', fontSize: '12.5px', borderRadius: '6px', border: '1px solid var(--line)' }}
                  />
                  <button type="submit" className="btn btn-ghost" style={{ padding: '6px 12px', fontSize: '12.5px' }}>+</button>
                </form>
              </div>

              {/* Seção Histórico de Atividades */}
              <div>
                <h4 style={{ margin: '0 0 10px', fontSize: '13px', fontWeight: '700', color: 'var(--ink-soft)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Histórico de Atividades
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '180px', overflowY: 'auto', paddingRight: '4px' }}>
                  {activities.map(act => (
                    <div key={act.id} style={{ fontSize: '12px', lineHeight: '1.4', paddingBottom: '8px', borderBottom: '1px dashed var(--line)' }}>
                      <span style={{ fontWeight: '600', color: act.user_color || 'var(--accent)' }}>
                        {act.user_name || 'Sistema'}
                      </span>{' '}
                      <span style={{ color: 'var(--ink)' }}>{act.action_text}</span>
                      <div style={{ fontSize: '10px', color: 'var(--ink-soft)', marginTop: '2px' }}>
                        {new Date(act.created_at).toLocaleString('pt-BR', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}
                      </div>
                    </div>
                  ))}
                  {activities.length === 0 && (
                    <p style={{ fontSize: '12px', color: 'var(--ink-soft)', margin: 0 }}>Nenhuma atividade registrada.</p>
                  )}
                </div>
              </div>

            </div>
          )}

        </div>

      </div>
    </div>
  );
}
