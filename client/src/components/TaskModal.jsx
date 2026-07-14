import { useState, useEffect } from 'react';

export default function TaskModal({ task, columnId, users, onClose, onSave }) {
  // Estados para o Pedido
  const [title, setTitle] = useState(task ? task.title : '');
  const [description, setDescription] = useState(task ? task.description : '');
  const [assignedTo, setAssignedTo] = useState(task ? task.assigned_to : '');
  const [valorTotal, setValorTotal] = useState(task ? task.valor_total : '');
  
  // Estados para os Produtos Cadastrados
  const [products, setProducts] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState('');
  const [selectedCasca, setSelectedCasca] = useState(1);

  // 1. Carregar a lista de produtos salvos no banco de dados ao abrir o modal
  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const res = await fetch('/api/board/products', { credentials: 'include' });
        if (res.ok) {
          const data = await res.json();
          setProducts(data || []);
        }
      } catch (err) {
        console.error('Erro ao buscar produtos para o modal:', err);
      }
    };
    fetchProducts();
  }, []);

  // 2. Quando o usuário escolhe um sabor, atualiza automaticamente o Nome, Preço e Casca do Pedido
  const handleProductChange = (productId) => {
    setSelectedProduct(productId);
    const prod = products.find(p => p.id === Number(productId));
    if (prod) {
      setTitle(prod.name);
      setValorTotal(prod.price);
      setSelectedCasca(prod.cascas);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Une o sabor escolhido com observações extras na descrição do pedido
    const completeDescription = selectedProduct 
      ? `Sabor selecionado: ${title} (${selectedCasca} Casca(s)).\n\nObservações: ${description}`
      : description;

    const bodyData = {
      title,
      description: completeDescription,
      column_id: columnId,
      assigned_to: assignedTo ? Number(assignedTo) : null,
      valor_total: Number(valorTotal) || 0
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

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1200 }}>
      <div style={{ background: '#1e1e24', width: '500px', padding: '25px', borderRadius: '12px', border: '1px solid #2d2d35', color: '#fff' }}>
        
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h2 style={{ margin: 0, fontSize: '18px' }}>{task ? '📝 Detalhes do Pedido' : '🛍️ Novo Pedido'}</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#9ca3af', fontSize: '18px', cursor: 'pointer' }}>✕</button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          
          {/* Apenas para NOVOS pedidos: Mostra o seletor automático de sabores cadastrados */}
          {!task && (
            <div>
              <label style={{ display: 'block', fontSize: '12px', color: '#9ca3af', marginBottom: '5px' }}>SELECIONE O PRODUTO / SABOR</label>
              <select 
                value={selectedProduct} 
                onChange={(e) => handleProductChange(e.target.value)}
                style={{ width: '100%', padding: '10px', background: '#2d2d30', border: '1px solid #4b5563', color: '#fff', borderRadius: '6px' }}
              >
                <option value="">-- Escolha um sabor ou digite manualmente abaixo --</option>
                {products.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name} (R$ {Number(p.price).toFixed(2)} - {p.cascas} {p.cascas === 1 ? 'Casca' : 'Cascas'})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontSize: '12px', color: '#9ca3af', marginBottom: '5px' }}>NOME DO PEDIDO / CLIENTE</label>
            <input required type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex: Kinder Bueno - Cliente Maria" style={{ width: '100%', padding: '10px', background: '#2d2d30', border: '1px solid #4b5563', color: '#fff', borderRadius: '6px' }} />
          </div>

          <div style={{ display: 'flex', gap: '15px' }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '12px', color: '#9ca3af', marginBottom: '5px' }}>VALOR TOTAL (R$)</label>
              <input required type="number" step="0.01" value={valorTotal} onChange={(e) => setValorTotal(e.target.value)} style={{ width: '100%', padding: '10px', background: '#2d2d30', border: '1px solid #4b5563', color: '#fff', borderRadius: '6px' }} />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '12px', color: '#9ca3af', marginBottom: '5px' }}>ATRIBUIR A</label>
              <select value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} style={{ width: '100%', padding: '10px', background: '#2d2d30', border: '1px solid #4b5563', color: '#fff', borderRadius: '6px' }}>
                <option value="">Ninguém</option>
                {users.map(u => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', color: '#9ca3af', marginBottom: '5px' }}>OBSERVAÇÕES DO PEDIDO</label>
            <textarea rows="4" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex: Sem açúcar, entrega às 14h, etc..." style={{ width: '100%', padding: '10px', background: '#2d2d30', border: '1px solid #4b5563', color: '#fff', borderRadius: '6px', resize: 'none' }}></textarea>
          </div>

          <button type="submit" style={{ background: '#ec4899', color: '#fff', border: 'none', padding: '12px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '14px', marginTop: '10px' }}>
            {task ? 'Atualizar Pedido' : 'Criar Pedido'}
          </button>
        </form>
      </div>
    </div>
  );
}
