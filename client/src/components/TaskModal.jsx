import { useEffect, useState } from 'react';

export default function TaskModal({ task, columnId, users, onClose, onSave, onDelete }) {
  // Estados padrão mantidos para compatibilidade
  const [title, setTitle] = useState(task?.title || '');
  const [description, setDescription] = useState(task?.description || '');
  const [priority, setPriority] = useState(task?.priority || 'normal');
  const [dueDate, setDueDate] = useState(task?.due_date || '');
  const [assigneeId, setAssigneeId] = useState(task?.assignee_id || '');

  // --- NOVOS ESTADOS PARA GESTÃO DE ENCOMENDAS ---
  const [cliente, setCliente] = useState(task?.cliente || '');
  const [sabor, setSabor] = useState(task?.sabor || 'Kinder Bueno');
  const [tamanho, setTamanho] = useState(task?.tamanho || 'M');
  const [tipoCasca, setTipoCasca] = useState(task?.tipo_casca || 'Preto');
  const [qtdCasca, setQtdCasca] = useState(task?.qtd_casca || 1);
  const [quantidade, setQuantidade] = useState(task?.quantidade || 1);
  const [valorUnitario, setValorUnitario] = useState(task?.valor_unitario || 0);
  const [valorTotal, setValorTotal] = useState(task?.valor_total || 0);
  const [statusPagamento, setStatusPagamento] = useState(task?.status_pagamento || 'Pendente');
  const [formaPagamento, setFormaPagamento] = useState(task?.forma_pagamento || 'Pix');
  const [vendedor, setVendedor] = useState(task?.vendedor || '');

  // Efeito para calcular o Valor Total automaticamente na tela
  useEffect(() => {
    const total = (Number(quantidade) || 0) * (Number(valorUnitario) || 0);
    setValorTotal(total);
  }, [quantidade, valorUnitario]);

  // Sincroniza o Título do card automaticamente com o nome do Cliente (com dependências corrigidas)
  useEffect(() => {
    if (cliente && !title) {
      setTitle(`Pedido - ${cliente}`);
    }
  }, [cliente, title]);

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  function handleSubmit(e) {
    e.preventDefault();
    
    const finalTitle = cliente ? `Pedido: ${cliente}` : title;
    if (!finalTitle.trim()) return;

    onSave({
      title: finalTitle.trim(),
      description,
      priority,
      due_date: dueDate || null,
      assignee_id: assigneeId || null,
      column_id: columnId,
      
      cliente,
      sabor,
      tamanho,
      tipo_casca: tipoCasca,
      qtd_casca: Number(qtdCasca),
      quantidade: Number(quantidade),
      valor_unitario: Number(valorUnitario),
      valor_total: Number(valorTotal),
      status_pagamento: statusPagamento,
      forma_pagamento: formaPagamento,
      vendedor
    });
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose} style={{ backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()} style={{ background: '#1e1e24', color: '#fff', borderRadius: '12px', border: '1px solid #2d2d35', maxWidth: '600px', width: '100%', padding: '24px', overflowY: 'auto', maxHeight: '90vh' }}>
        
        <div className="modal-title-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #2d2d35', paddingBottom: '12px', marginBottom: '20px' }}>
          <h2 style={{ margin: 0, fontSize: '20px' }}>{task ? 'Detalhes do Pedido' : 'Adicionar Novo Pedido'}</h2>
          <button type="button" className="icon-btn" onClick={onClose} style={{ color: '#9ca3af', background: 'transparent', border: 'none', fontSize: '18px', cursor: 'pointer' }}>✕</button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          {/* SEÇÃO 1: Dados Básicos do Cliente */}
          <div className="field-row" style={{ display: 'flex', gap: '16px' }}>
            <div className="field" style={{ flex: 2 }}>
              <label style={{ display: 'block', fontSize: '12px', color: '#9ca3af', marginBottom: '4px' }}>Nome do Cliente</label>
              <input value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="Ex: Maria Silva" required style={{ background: '#2d2d30', color: '#fff', border: '1px solid #4b5563', padding: '8px', borderRadius: '6px', width: '100%', boxSizing: 'border-box' }} />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '12px', color: '#9ca3af', marginBottom: '4px' }}>Vendedor</label>
              <input value={vendedor} onChange={(e) => setVendedor(e.target.value)} placeholder="Quem vendeu?" style={{ background: '#2d2d30', color: '#fff', border: '1px solid #4b5563', padding: '8px', borderRadius: '6px', width: '100%', boxSizing: 'border-box' }} />
            </div>
          </div>

          {/* SEÇÃO 2: Especificações do Doce */}
          <div className="field-row" style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <div className="field" style={{ flex: 1, minWidth: '130px' }}>
              <label style={{ display: 'block', fontSize: '12px', color: '#9ca3af', marginBottom: '4px' }}>Sabor</label>
              <select value={sabor} onChange={(e) => setSabor(e.target.value)} style={{ background: '#2d2d30', color: '#fff', border: '1px solid #4b5563', padding: '8px', borderRadius: '6px', width: '100%' }}>
                <option value="Kinder Bueno">Kinder Bueno</option>
                <option value="Oreo com Nutella">Oreo com Nutella</option>
                <option value="Ninho com Morango">Ninho com Morango</option>
                <option value="Brigadeiro Tradicional">Brigadeiro Tradicional</option>
                <option value="Pistache">Pistache</option>
                <option value="Outro">Outro Sabor</option>
              </select>
            </div>

            <div className="field" style={{ flex: 1, minWidth: '100px' }}>
              <label style={{ display: 'block', fontSize: '12px', color: '#9ca3af', marginBottom: '4px' }}>Tamanho</label>
              <input value={tamanho} onChange={(e) => setTamanho(e.target.value)} placeholder="P, M, G" style={{ background: '#2d2d30', color: '#fff', border: '1px solid #4b5563', padding: '8px', borderRadius: '6px', width: '100%', boxSizing: 'border-box' }} />
            </div>

            <div className="field" style={{ flex: 1, minWidth: '120px' }}>
              <label style={{ display: 'block', fontSize: '12px', color: '#9ca3af', marginBottom: '4px' }}>Tipo de Casca</label>
              <select value={tipoCasca} onChange={(e) => setTipoCasca(e.target.value)} style={{ background: '#2d2d30', color: '#fff', border: '1px solid #4b5563', padding: '8px', borderRadius: '6px', width: '100%' }}>
                <option value="Preto">Chocolate Preto</option>
                <option value="Branco">Chocolate Branco</option>
                <option value="Crocante">Crocante</option>
              </select>
            </div>

            <div className="field" style={{ width: '80px' }}>
              <label style={{ display: 'block', fontSize: '12px', color: '#9ca3af', marginBottom: '4px' }}>Qtd Casca</label>
              <input type="number" min="1" value={qtdCasca} onChange={(e) => setQtdCasca(e.target.value)} style={{ background: '#2d2d30', color: '#fff', border: '1px solid #4b5563', padding: '8px', borderRadius: '6px', width: '100%', boxSizing: 'border-box' }} />
            </div>
          </div>

          {/* SEÇÃO 3: Quantidades e Valores Financeiros */}
          <div className="field-row" style={{ display: 'flex', gap: '16px', background: '#222227', padding: '12px', borderRadius: '8px', border: '1px solid #2d2d32' }}>
            <div className="field" style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '12px', color: '#a3a3a3', marginBottom: '4px' }}>Quantidade</label>
              <input type="number" min="1" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} style={{ background: '#18181c', color: '#fff', border: '1px solid #4b5563', padding: '8px', borderRadius: '6px', width: '100%', boxSizing: 'border-box' }} />
            </div>

            <div className="field" style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '12px', color: '#a3a3a3', marginBottom: '4px' }}>Valor Unitário</label>
              <input type="number" step="0.01" value={valorUnitario} onChange={(e) => setValorUnitario(e.target.value)} style={{ background: '#18181c', color: '#fff', border: '1px solid #4b5563', padding: '8px', borderRadius: '6px', width: '100%', boxSizing: 'border-box' }} />
            </div>

            <div className="field" style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '12px', color: '#ec4899', fontWeight: 'bold', marginBottom: '4px' }}>Valor Total (R$)</label>
              <input type="number" value={valorTotal} disabled style={{ background: '#2d2d30', color: '#ec4899', fontWeight: 'bold', border: '1px solid #ec4899', padding: '8px', borderRadius: '6px', width: '100%', cursor: 'not-allowed', boxSizing: 'border-box' }} />
            </div>
          </div>

          {/* SEÇÃO 4: Pagamento e Prazo */}
          <div className="field-row" style={{ display: 'flex', gap: '16px' }}>
            <div className="field" style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '12px', color: '#9ca3af', marginBottom: '4px' }}>Status Pagamento</label>
              <select value={statusPagamento} onChange={(e) => setStatusPagamento(e.target.value)} style={{ background: '#2d2d30', color: '#fff', border: '1px solid #4b5563', padding: '8px', borderRadius: '6px', width: '100%' }}>
                <option value="Pendente">❌ Pendente</option>
                <option value="Pago">✅ Pago</option>
              </select>
            </div>

            <div className="field" style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '12px', color: '#9ca3af', marginBottom: '4px' }}>Forma de Pagamento</label>
              <select value={formaPagamento} onChange={(e) => setFormaPagamento(e.target.value)} style={{ background: '#2d2d30', color: '#fff', border: '1px solid #4b5563', padding: '8px', borderRadius: '6px', width: '100%' }}>
                <option value="Pix">Pix</option>
                <option value="Dinheiro">Dinheiro</option>
                <option value="Cartão Crédito">Cartão de Crédito</option>
                <option value="Cartão Débito">Cartão de Débito</option>
              </select>
            </div>

            <div className="field" style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '12px', color: '#9ca3af', marginBottom: '4px' }}>Data de Entrega</label>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} style={{ background: '#2d2d30', color: '#fff', border: '1px solid #4b5563', padding: '8px', borderRadius: '6px', width: '100%', boxSizing: 'border-box' }} />
            </div>
          </div>

          {/* SEÇÃO 5: Observações adicionais */}
          <div className="field">
            <label style={{ display: 'block', fontSize: '12px', color: '#9ca3af', marginBottom: '4px' }}>Especificações / Observações</label>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex: Adicionar laço vermelho para presente..." style={{ background: '#2d2d30', color: '#fff', border: '1px solid #4b5563', padding: '8px', borderRadius: '6px', width: '100%', boxSizing: 'border-box' }} />
          </div>

          {/* SEÇÃO DE BOTÕES FINAIS */}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px', borderTop: '1px solid #2d2d35', paddingTop: '16px' }}>
            {task ? (
              <button type="button" onClick={() => onDelete(task.id)} style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontWeight: '500' }}>
                🗑️ Excluir Pedido
              </button>
            ) : <span />}
            <div style={{ display: 'flex', gap: '12px' }}>
              <button type="button" onClick={onClose} style={{ background: 'transparent', border: '1px solid #4b5563', color: '#fff', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer' }}>
                Cancelar
              </button>
              <button type="submit" style={{ background: '#ec4899', color: '#fff', border: 'none', padding: '8px 20px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}>
                Salvar Pedido
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
