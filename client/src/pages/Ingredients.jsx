import React, { useState, useEffect, useCallback } from 'react';
import api from '../services/api';

export default function Ingredients() {
  const [ingredients, setIngredients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Estado para criação/edição de insumo
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingIngredient, setEditingIngredient] = useState(null);

  // Campos do formulário
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('g');
  const [unitCost, setUnitCost] = useState('');
  const [stockQuantity, setStockQuantity] = useState('');
  const [minStock, setMinStock] = useState('');

  // Buscar insumos da API
  const fetchIngredients = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/ingredients');
      setIngredients(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erro ao buscar insumos:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchIngredients();
  }, [fetchIngredients]);

  const handleOpenForm = (ing = null) => {
    if (ing) {
      setEditingIngredient(ing);
      setName(ing.name || '');
      setUnit(ing.unit || 'g');
      setUnitCost((ing.unit_cost ?? ing.cost) ?? '');
      setStockQuantity((ing.stock_quantity ?? ing.stock) ?? '');
      setMinStock(ing.min_stock ?? '');
    } else {
      setEditingIngredient(null);
      setName('');
      setUnit('g');
      setUnitCost('');
      setStockQuantity('');
      setMinStock('');
    }
    setIsFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      alert('Informe ao menos o nome do insumo.');
      return;
    }

    const payload = {
      name: name.trim(),
      unit,
      unit_cost: unitCost !== '' ? parseFloat(unitCost) : 0,
      stock_quantity: stockQuantity !== '' ? parseFloat(stockQuantity) : 0,
      min_stock: minStock !== '' ? parseFloat(minStock) : 0
    };

    try {
      if (editingIngredient) {
        await api.put(`/ingredients/${editingIngredient.id}`, payload);
      } else {
        await api.post('/ingredients', payload);
      }
      setIsFormOpen(false);
      fetchIngredients();
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao salvar insumo.');
    }
  };

  const handleDelete = async (id, ingName) => {
    if (!window.confirm(`Deseja realmente excluir o insumo "${ingName}"?`)) return;
    try {
      await api.delete(`/ingredients/${id}`);
      fetchIngredients();
    } catch (err) {
      alert('Erro ao excluir insumo.');
    }
  };

  const filteredIngredients = ingredients.filter((ing) =>
    ing.name?.toLowerCase().includes(searchTerm.toLowerCase().trim())
  );

  return (
    <div style={{ padding: '8px 4px', color: 'var(--ink)' }}>
      {/* Cabeçalho */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: 'bold' }}>🧈 Estoque de Insumos & Matéria-Prima</h1>
          <p style={{ opacity: 0.7, fontSize: '14px' }}>Gerencie os ingredientes e embalagens utilizados nas fichas técnicas</p>
        </div>

        <button 
          type="button"
          onClick={() => handleOpenForm()} 
          style={{ backgroundColor: '#e11d48', color: '#fff', border: 'none', padding: '10px 16px', borderRadius: '8px', cursor: 'pointer', fontWeight: '600' }}
        >
          + Novo Insumo
        </button>
      </div>

      {/* Formulário de Cadastro/Edição */}
      {isFormOpen && (
        <div style={{ marginBottom: '24px', padding: '20px', background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '12px' }}>
          <h2 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '16px', color: '#f43f5e' }}>
            {editingIngredient ? '✏️ Editar Insumo' : '✨ Novo Insumo'}
          </h2>

          <form onSubmit={handleSave} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', alignItems: 'end' }}>
            <div>
              <label style={{ fontSize: '12px', opacity: 0.8, display: 'block', marginBottom: '4px' }}>Nome do Insumo</label>
              <input 
                type="text" 
                placeholder="Ex: Leite Condensado Moça 395g"
                value={name} 
                onChange={(e) => setName(e.target.value)} 
                style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(0,0,0,0.2)', color: '#fff' }}
              />
            </div>

            <div>
              <label style={{ fontSize: '12px', opacity: 0.8, display: 'block', marginBottom: '4px' }}>Unidade de Medida</label>
              <select 
                value={unit} 
                onChange={(e) => setUnit(e.target.value)}
                style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(0,0,0,0.2)', color: '#fff' }}
              >
                <option value="g">Grama (g)</option>
                <option value="kg">Quilograma (kg)</option>
                <option value="ml">Mililitro (ml)</option>
                <option value="L">Litro (L)</option>
                <option value="un">Unidade (un)</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '12px', opacity: 0.8, display: 'block', marginBottom: '4px' }}>Custo por Unidade (R$)</label>
              <input 
                type="number" 
                step="0.0001" 
                placeholder="0.00"
                value={unitCost} 
                onChange={(e) => setUnitCost(e.target.value)} 
                style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(0,0,0,0.2)', color: '#fff' }}
              />
            </div>

            <div>
              <label style={{ fontSize: '12px', opacity: 0.8, display: 'block', marginBottom: '4px' }}>Estoque Atual</label>
              <input 
                type="number" 
                step="0.01"
                placeholder="0"
                value={stockQuantity} 
                onChange={(e) => setStockQuantity(e.target.value)} 
                style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(0,0,0,0.2)', color: '#fff' }}
              />
            </div>

            <div>
              <label style={{ fontSize: '12px', opacity: 0.8, display: 'block', marginBottom: '4px' }}>Estoque Mínimo</label>
              <input 
                type="number" 
                step="0.01"
                placeholder="0"
                value={minStock} 
                onChange={(e) => setMinStock(e.target.value)} 
                style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(0,0,0,0.2)', color: '#fff' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '8px', gridColumn: '1 / -1', justifyContent: 'flex-end', marginTop: '10px' }}>
              <button 
                type="button" 
                onClick={() => setIsFormOpen(false)} 
                style={{ padding: '8px 16px', background: 'transparent', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', borderRadius: '6px', cursor: 'pointer' }}
              >
                Cancelar
              </button>
              <button 
                type="submit" 
                style={{ padding: '8px 16px', background: '#e11d48', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: '600' }}
              >
                Salvar Insumo
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Pesquisa */}
      <div style={{ marginBottom: '20px', maxWidth: '420px' }}>
        <input 
          type="text" 
          placeholder="Pesquisar insumo..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.03)', color: '#fff' }}
        />
      </div>

      {/* Tabela de Insumos */}
      <div style={{ overflowX: 'auto', background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.06)', borderRadius: '12px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '600px' }}>
          <thead>
            <tr style={{ 
              borderBottom: '1px solid rgba(255, 255, 255, 0.08)', 
              background: 'rgba(255, 255, 255, 0.02)',
              opacity: 0.7,
              fontSize: '11px',
              textTransform: 'uppercase',
              letterSpacing: '0.05em'
            }}>
              <th style={{ padding: '16px' }}>Insumo</th>
              <th style={{ padding: '16px' }}>Unidade</th>
              <th style={{ padding: '16px' }}>Custo Unitário</th>
              <th style={{ padding: '16px' }}>Estoque Atual</th>
              <th style={{ padding: '16px' }}>Estoque Mínimo</th>
              <th style={{ padding: '16px', textAlign: 'center' }}>Ações</th>
            </tr>
          </thead>
          <tbody style={{ fontSize: '13.5px' }}>
            {loading ? (
              <tr>
                <td colSpan="6" style={{ padding: '32px', textAlign: 'center', opacity: 0.6 }}>
                  Carregando insumos...
                </td>
              </tr>
            ) : filteredIngredients.length === 0 ? (
              <tr>
                <td colSpan="6" style={{ padding: '32px', textAlign: 'center', opacity: 0.6 }}>
                  Nenhum insumo cadastrado.
                </td>
              </tr>
            ) : (
              filteredIngredients.map((ing) => {
                const stockQty = Number(ing.stock_quantity ?? ing.stock ?? 0);
                const minStockQty = Number(ing.min_stock ?? 0);
                const isLowStock = stockQty <= minStockQty && minStockQty > 0;
                const cost = Number(ing.unit_cost ?? ing.cost ?? 0);
                
                return (
                  <tr key={ing.id} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.04)' }}>
                    <td style={{ padding: '12px 16px', fontWeight: 600 }}>
                      {ing.name}
                      {isLowStock && (
                        <span style={{ marginLeft: '8px', fontSize: '10px', padding: '2px 6px', borderRadius: '4px', background: 'rgba(239,68,68,0.2)', color: '#f87171', border: '1px solid rgba(239,68,68,0.4)' }}>
                          ⚠️ Estoque Baixo
                        </span>
                      )}
                    </td>

                    <td style={{ padding: '12px 16px', opacity: 0.8 }}>
                      {ing.unit}
                    </td>

                    <td style={{ padding: '12px 16px', fontFamily: 'monospace' }}>
                      R$ {cost.toFixed(4)} / {ing.unit}
                    </td>

                    <td style={{ padding: '12px 16px', fontWeight: isLowStock ? 'bold' : 'normal', color: isLowStock ? '#ef4444' : 'inherit' }}>
                      {stockQty} {ing.unit}
                    </td>

                    <td style={{ padding: '12px 16px', opacity: 0.7 }}>
                      {minStockQty} {ing.unit}
                    </td>

                    <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                      <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                        <button 
                          type="button"
                          onClick={() => handleOpenForm(ing)} 
                          style={{ padding: '5px 10px', fontSize: '12px', borderRadius: '6px', border: '1px solid rgba(255, 255, 255, 0.2)', background: 'transparent', color: '#fff', cursor: 'pointer' }}
                        >
                          ✏️ Editar
                        </button>
                        <button 
                          type="button"
                          onClick={() => handleDelete(ing.id, ing.name)}
                          style={{ padding: '5px 10px', fontSize: '12px', borderRadius: '6px', border: '1px solid rgba(239, 68, 68, 0.3)', background: 'rgba(239, 68, 68, 0.15)', color: '#fca5a5', cursor: 'pointer' }}
                        >
                          🗑️ Excluir
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
