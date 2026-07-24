import { useState, useEffect } from 'react';

export default function Stock() {
  const [ingredients, setIngredients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: '', unit: 'g', stock_quantity: '', min_stock: '', cost_price: '' });

  // Carregar insumos do banco de dados
  const fetchIngredients = async () => {
    try {
      const res = await fetch('/api/ingredients');
      if (res.ok) {
        const data = await res.json();
        setIngredients(data);
      }
    } catch (err) {
      console.error('Erro ao buscar insumos:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIngredients();
  }, []);

  // Cadastrar novo insumo
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name) return alert('Digite o nome do insumo!');

    try {
      const res = await fetch('/api/ingredients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });

      if (res.ok) {
        setForm({ name: '', unit: 'g', stock_quantity: '', min_stock: '', cost_price: '' });
        fetchIngredients();
      }
    } catch (err) {
      console.error('Erro ao cadastrar insumo:', err);
    }
  };

  // Excluir insumo
  const handleDelete = async (id) => {
    if (!confirm('Deseja excluir este insumo?')) return;
    try {
      const res = await fetch(`/api/ingredients/${id}`, { method: 'DELETE' });
      if (res.ok) fetchIngredients();
    } catch (err) {
      console.error('Erro ao deletar insumo:', err);
    }
  };

  return (
    <div style={{ padding: '24px', color: '#fff', maxWidth: '1000px', margin: '0 auto' }}>
      <h2>📦 Controle de Estoque & Insumos</h2>
      <p style={{ opacity: 0.8, marginBottom: '20px' }}>
        Cadastre as matérias-primas e embalagens usadas nos produtos do Red'elicias.
      </p>

      {/* Formulário de Cadastro */}
      <form onSubmit={handleSubmit} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr auto', gap: '10px', background: 'rgba(255,255,255,0.05)', padding: '16px', borderRadius: '12px', marginBottom: '24px' }}>
        <input 
          type="text" 
          placeholder="Nome (ex: Leite Condensado)" 
          value={form.name} 
          onChange={e => setForm({...form, name: e.target.value})}
          style={{ padding: '8px', borderRadius: '6px', border: '1px solid #444', background: '#222', color: '#fff' }}
        />
        <select 
          value={form.unit} 
          onChange={e => setForm({...form, unit: e.target.value})}
          style={{ padding: '8px', borderRadius: '6px', border: '1px solid #444', background: '#222', color: '#fff' }}
        >
          <option value="g">Grama (g)</option>
          <option value="kg">Quilo (kg)</option>
          <option value="ml">Militro (ml)</option>
          <option value="un">Unidade (un)</option>
        </select>
        <input 
          type="number" 
          placeholder="Qtd Atual" 
          value={form.stock_quantity} 
          onChange={e => setForm({...form, stock_quantity: e.target.value})}
          style={{ padding: '8px', borderRadius: '6px', border: '1px solid #444', background: '#222', color: '#fff' }}
        />
        <input 
          type="number" 
          placeholder="Qtd Mínima" 
          value={form.min_stock} 
          onChange={e => setForm({...form, min_stock: e.target.value})}
          style={{ padding: '8px', borderRadius: '6px', border: '1px solid #444', background: '#222', color: '#fff' }}
        />
        <input 
          type="number" 
          step="0.01" 
          placeholder="Custo (R$)" 
          value={form.cost_price} 
          onChange={e => setForm({...form, cost_price: e.target.value})}
          style={{ padding: '8px', borderRadius: '6px', border: '1px solid #444', background: '#222', color: '#fff' }}
        />
        <button type="submit" style={{ padding: '8px 16px', background: '#e11d48', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}>
          + Adicionar
        </button>
      </form>

      {/* Tabela de Insumos */}
      {loading ? (
        <p>Carregando insumos...</p>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse', background: 'rgba(255,255,255,0.02)', borderRadius: '12px', overflow: 'hidden' }}>
          <thead>
            <tr style={{ background: 'rgba(255,255,255,0.1)', textAlign: 'left' }}>
              <th style={{ padding: '12px' }}>Insumo</th>
              <th style={{ padding: '12px' }}>Unidade</th>
              <th style={{ padding: '12px' }}>Em Estoque</th>
              <th style={{ padding: '12px' }}>Estoque Mínimo</th>
              <th style={{ padding: '12px' }}>Custo Unitário</th>
              <th style={{ padding: '12px' }}>Ações</th>
            </tr>
          </thead>
          <tbody>
            {ingredients.map((item) => {
              const isLow = Number(item.stock_quantity) <= Number(item.min_stock);
              return (
                <tr key={item.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <td style={{ padding: '12px', fontWeight: 'bold' }}>{item.name}</td>
                  <td style={{ padding: '12px' }}>{item.unit}</td>
                  <td style={{ padding: '12px', color: isLow ? '#f87171' : '#4ade80', fontWeight: 'bold' }}>
                    {item.stock_quantity} {item.unit} {isLow && '⚠️ (Baixo)'}
                  </td>
                  <td style={{ padding: '12px' }}>{item.min_stock} {item.unit}</td>
                  <td style={{ padding: '12px' }}>R$ {Number(item.cost_price).toFixed(2)}</td>
                  <td style={{ padding: '12px' }}>
                    <button onClick={() => handleDelete(item.id)} style={{ background: 'transparent', border: 'none', color: '#f87171', cursor: 'pointer' }}>
                      🗑️
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
