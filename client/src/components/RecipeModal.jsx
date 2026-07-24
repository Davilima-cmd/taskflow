import { useState, useEffect } from 'react';

export default function RecipeModal({ product, onClose }) {
  const [ingredientsList, setIngredientsList] = useState([]);
  const [recipe, setRecipe] = useState([]);
  const [selectedIngredient, setSelectedIngredient] = useState('');
  const [quantity, setQuantity] = useState('');
  const [loading, setLoading] = useState(true);

  // Carrega insumos disponíveis e a receita atual do produto
  useEffect(() => {
    async function loadData() {
      try {
        const [resIngredients, resRecipe] = await Promise.all([
          fetch('/api/ingredients'),
          fetch(`/api/product-ingredients/${product.id}`)
        ]);

        if (resIngredients.ok) setIngredientsList(await resIngredients.json());
        if (resRecipe.ok) setRecipe(await resRecipe.json());
      } catch (err) {
        console.error('Erro ao carregar dados da ficha técnica:', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [product.id]);

  // Adicionar insumo à ficha técnica
  const handleAddIngredient = async (e) => {
    e.preventDefault();
    if (!selectedIngredient || !quantity) return alert('Selecione um insumo e a quantidade!');

    try {
      const res = await fetch('/api/product-ingredients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: product.id,
          ingredient_id: selectedIngredient,
          quantity: Number(quantity)
        })
      });

      if (res.ok) {
        // Recarrega a receita atualizada
        const updatedRecipe = await fetch(`/api/product-ingredients/${product.id}`).then(r => r.json());
        setRecipe(updatedRecipe);
        setSelectedIngredient('');
        setQuantity('');
      }
    } catch (err) {
      console.error('Erro ao adicionar ingrediente:', err);
    }
  };

  // Remover insumo da ficha técnica
  const handleRemove = async (id) => {
    try {
      const res = await fetch(`/api/product-ingredients/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setRecipe(recipe.filter(item => item.id !== id));
      }
    } catch (err) {
      console.error('Erro ao remover ingrediente:', err);
    }
  };

  // Cálculo do Custo Total de Produção
  const totalCost = recipe.reduce((acc, item) => {
    return acc + (Number(item.quantity) * Number(item.cost_price || 0));
  }, 0);

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
    }}>
      <div style={{
        background: '#18181b', color: '#fff', padding: '24px',
        borderRadius: '16px', width: '90%', maxWidth: '550px',
        border: '1px solid rgba(255,255,255,0.1)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h3>📖 Ficha Técnica: {product.name}</h3>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: '#aaa', fontSize: '18px', cursor: 'pointer' }}>✖</button>
        </div>

        {/* Formulário para adicionar ingrediente */}
        <form onSubmit={handleAddIngredient} style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
          <select 
            value={selectedIngredient} 
            onChange={e => setSelectedIngredient(e.target.value)}
            style={{ flex: 2, padding: '8px', borderRadius: '6px', background: '#27272a', color: '#fff', border: '1px solid #3f3f46' }}
          >
            <option value="">Selecione o Insumo...</option>
            {ingredientsList.map(ing => (
              <option key={ing.id} value={ing.id}>{ing.name} ({ing.unit})</option>
            ))}
          </select>
          <input 
            type="number" 
            placeholder="Qtd usada" 
            value={quantity} 
            onChange={e => setQuantity(e.target.value)}
            style={{ flex: 1, padding: '8px', borderRadius: '6px', background: '#27272a', color: '#fff', border: '1px solid #3f3f46' }}
          />
          <button type="submit" style={{ padding: '8px 12px', background: '#e11d48', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer' }}>
            + Adicionar
          </button>
        </form>

        {/* Tabela de Insumos da Receita */}
        {loading ? <p>Carregando receita...</p> : (
          <div style={{ maxHeight: '200px', overflowY: 'auto', marginBottom: '16px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #3f3f46', color: '#a1a1aa' }}>
                  <th style={{ padding: '8px' }}>Insumo</th>
                  <th style={{ padding: '8px' }}>Quantidade</th>
                  <th style={{ padding: '8px' }}>Custo Est.</th>
                  <th style={{ padding: '8px' }}>Ação</th>
                </tr>
              </thead>
              <tbody>
                {recipe.length === 0 ? (
                  <tr>
                    <td colSpan="4" style={{ padding: '12px', textAlign: 'center', opacity: 0.6 }}>Nenhum insumo vinculado ainda.</td>
                  </tr>
                ) : recipe.map(item => (
                  <tr key={item.id} style={{ borderBottom: '1px solid #27272a' }}>
                    <td style={{ padding: '8px' }}>{item.name}</td>
                    <td style={{ padding: '8px' }}>{item.quantity} {item.unit}</td>
                    <td style={{ padding: '8px' }}>R$ {(Number(item.quantity) * Number(item.cost_price || 0)).toFixed(2)}</td>
                    <td style={{ padding: '8px' }}>
                      <button onClick={() => handleRemove(item.id)} style={{ background: 'transparent', border: 'none', color: '#f87171', cursor: 'pointer' }}>🗑️</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Resumo Financeiro da Ficha Técnica */}
        <div style={{ background: '#27272a', padding: '12px', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Custo de Produção Calculado:</span>
          <strong style={{ color: '#4ade80', fontSize: '16px' }}>R$ {totalCost.toFixed(2)}</strong>
        </div>
      </div>
    </div>
  );
}
