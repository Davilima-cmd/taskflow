import { useEffect, useState } from 'react';

export default function TaskModal({ task, columnId, users = [], onClose, onSave, onDelete }) {
  // Estados padrão obrigatórios do ecossistema do Kanban
  const [title, setTitle] = useState(task?.title || '');
  const [description, setDescription] = useState(task?.description || '');
  const [priority, setPriority] = useState(task?.priority || 'normal');
  const [dueDate, setDueDate] = useState(task?.due_date || '');
  const [assigneeId, setAssigneeId] = useState(task?.assignee_id || '');

  // Estados customizados para os doces (com fallbacks garantidos)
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

  // Cálculo do total automático
  useEffect(() => {
    const total = (Number(quantidade) || 0) * (Number(valorUnitario) || 0);
    setValorTotal(total);
  }, [quantidade, valorUnitario]);

  // Tecla de atalho para fechar
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  function handleSubmit(e) {
    e.preventDefault();
    
    // Define um título automático bonito para o Kanban caso não tenha digitado
    const finalTitle = cliente ? `Pedido: ${cliente}` : (title || 'Novo Pedido');

    onSave({
      title: finalTitle.trim(),
      description: description || '',
      priority,
      due_date: dueDate || null,
      assignee_id: assigneeId || null,
      column_id: columnId,
      
      // Envio higienizado dos dados
      cliente: cliente.trim(),
      sabor,
      tamanho,
      tipo_casca: tipoCasca,
      qtd_casca: Number(qtdCasca) || 1,
      quantidade: Number(quantidade) || 1,
      valor_unitario: Number(valorUnitario) || 0,
      valor_total: Number(total) || Number(valorTotal) || 0,
      status_pagamento: statusPagamento,
      forma_pagamento: formaPagamento,
      vendedor: vendedor.trim()
    });
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()} style={{ maxWidth: '600px', width: '100%', color: '#fff' }}>
        
        <div className="modal-title-row">
          <h2>{task ? 'Detalhes do Pedido' : 'Novo Pedido'}</h2>
          <button type="button" className="icon-btn" onClick={onClose}>✕</button>
        </div>

        <form onSubmit={handleSubmit}>
          
          {/* Cliente e Vendedor */}
          <div className="field-row">
            <div className="field">
              <label>Nome do Cliente</label>
              <input value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="Ex: Maria Silva" required />
            </div>
            <div className="field">
              <label>Vendedor</label>
              <input value={vendedor} onChange={(e) => setVendedor(e.target.value)} placeholder="Quem vendeu?" />
            </div>
          </div>

          {/* Sabor, Tamanho e Casca */}
          <div className="field-row" style={{ flexWrap: 'wrap' }}>
            <div className="field">
              <label>Sabor</label>
              <select value={sabor} onChange={(e) => setSabor(e.target.value)}>
                <option value="Kinder Bueno">Kinder Bueno</option>
                <option value="Oreo com Nutella">Oreo com Nutella</option>
                <option value="Ninho com Morango">Ninho com Morango</option>
                <option value="Brigadeiro Tradicional">Brigadeiro Tradicional</option>
                <option value="Pistache">Pistache</option>
                <option value="Outro">Outro Sabor</option>
              </select>
            </div>

            <div className="field">
              <label>Tamanho</label>
              <input value={tamanho} onChange={(e) => setTamanho(e.target.value)} placeholder="P, M, G" />
            </div>

            <div className="field">
              <label>Tipo de Casca</label>
              <select value={tipoCasca} onChange={(e) => setTipoCasca(e.target.value)}>
                <option value="Preto">Chocolate Preto</option>
                <option value="Branco">Chocolate Branco</option>
                <option value="Crocante">Crocante</option>
              </select>
            </div>

            <div className="field" style={{ maxWidth: '80px' }}>
              <label>Qtd Casca</label>
              <input type="number" min="1" value={qtdCasca} onChange={(e) => setQtdCasca(e.target.value)} />
            </div>
          </div>

          {/* Valores */}
          <div className="field-row" style={{ background: 'rgba(255,255,255,0.05)', padding: '10px', borderRadius: '6px' }}>
            <div className="field">
              <label>Quantidade total</label>
              <input type="number" min="1" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} />
            </div>

            <div className="field">
              <label>Valor Unitário (R$)</label>
              <input type="number" step="0.01" value={valorUnitario} onChange={(e) => setValorUnitario(e.target.value)} />
            </div>

            <div className="field">
              <label style={{ color: '#ec4899', fontWeight: 'bold' }}>Valor Total (R$)</label>
              <input type="number" value={valorTotal} disabled style={{ color: '#ec4899', fontWeight: 'bold' }} />
            </div>
          </div>

          {/* Pagamento e Entrega */}
          <div className="field-row">
            <div className="field">
              <label>Status Pagamento</label>
              <select value={statusPagamento} onChange={(e) => setStatusPagamento(e.target.value)}>
                <option value="Pendente">❌ Pendente</option>
                <option value="Pago">✅ Pago</option>
              </select>
            </div>

            <div className="field">
              <label>Forma de Pagamento</label>
              <select value={formaPagamento} onChange={(e) => setFormaPagamento(e.target.value)}>
                <option value="Pix">Pix</option>
                <option value="Dinheiro">Dinheiro</option>
                <option value="Cartão Crédito">Cartão de Crédito</option>
                <option value="Cartão Débito">Cartão de Débito</option>
              </select>
            </div>

            <div className="field">
              <label>Data de Entrega</label>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </div>

          {/* Obs */}
          <div className="field">
            <label>Especificações / Observações</label>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex: Detalhes da fita, embalagem..." />
          </div>

          {/* Ações */}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '20px' }}>
            {task ? (
              <button type="button" className="btn-ghost btn" onClick={() => onDelete(task.id)} style={{ color: '#ef4444' }}>
                🗑️ Excluir Pedido
              </button>
            ) : <span />}
            <div style={{ display: 'flex', gap: '10px' }}>
              <button type="button" className="btn-ghost btn" onClick={onClose}>
                Cancelar
              </button>
              <button className="btn" type="submit" style={{ background: '#ec4899', borderColor: '#ec4899' }}>
                Salvar Pedido
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
