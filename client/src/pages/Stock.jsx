import React, { useState, useEffect, useCallback } from 'react';

const INITIAL_FORM_STATE = {
  name: '',
  unit: 'g',
  stock_quantity: '',
  min_stock: '',
  cost_price: ''
};

export default function Stock() {
  const [ingredients, setIngredients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM_STATE);

  // Carregar insumos do banco de dados
  const fetchIngredients = useCallback(async () => {
    try {
      const res = await fetch('/api/ingredients', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setIngredients(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('❌ Erro ao buscar insumos:', err);
    } font-sans {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchIngredients();
  }, [fetchIngredients]);

  // Prepara o formulário para edição
  const handleEdit = (item) => {
    setEditingId(item.id);
    setForm({
      name: item.name || '',
      unit: item.unit || 'g',
      stock_quantity: item.stock_quantity ?? '',
      min_stock: item.min_stock ?? '',
      cost_price: item.cost_price ?? ''
    });
  };

  // Cancela o modo de edição
  const handleCancelEdit = () => {
    setEditingId(null);
    setForm(INITIAL_FORM_STATE);
  };

  // Cadastrar ou Atualizar insumo
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return alert('Digite o nome do insumo!');

    setIsSubmitting(true);

    const payload = {
      name: form.name.trim(),
      unit: form.unit,
      stock_quantity: Number(form.stock_quantity) || 0,
      min_stock: Number(form.min_stock) || 0,
      cost_price: Number(form.cost_price) || 0
    };

    const url = editingId ? `/api/ingredients/${editingId}` : '/api/ingredients';
    const method = editingId ? 'PUT' : 'POST';

    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'include'
      });

      if (res.ok) {
        handleCancelEdit();
        fetchIngredients();
      } else {
        const errData = await res.json().catch(() => ({}));
        alert(errData.message || 'Erro ao salvar insumo.');
      }
    } catch (err) {
      console.error('❌ Erro ao salvar insumo:', err);
      alert('Erro de conexão ao salvar insumo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Excluir insumo
  const handleDelete = async (id, name) => {
    if (!window.confirm(`Deseja realmente excluir o insumo "${name}"?`)) return;

    try {
      const res = await fetch(`/api/ingredients/${id}`, {
        method: 'DELETE',
        credentials: 'include'
      });

      if (res.ok) {
        if (editingId === id) handleCancelEdit();
        fetchIngredients();
      } else {
        alert('Erro ao excluir insumo.');
      }
    } catch (err) {
      console.error('❌ Erro ao deletar insumo:', err);
      alert('Erro de conexão ao excluir insumo.');
    }
  };

  return (
    <div className="p-6 bg-slate-950 min-h-screen text-slate-100 font-sans">
      
      {/* Cabeçalho */}
      <div className="border-b border-slate-800 pb-4 mb-6">
        <h1 className="text-xl font-bold text-rose-500 flex items-center gap-2">
          📦 Controle de Estoque & Insumos
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Cadastre e acompanhe as matérias-primas e embalagens do Red'elicias.
        </p>
      </div>

      <div className="max-w-5xl space-y-6">
        
        {/* Formulário de Cadastro / Edição */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg">
          <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4 border-b border-slate-800 pb-2">
            {editingId ? '✏️ Editar Insumo' : '➕ Novo Insumo'}
          </h2>

          <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-3">
            <div className="md:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Nome</label>
              <input 
                type="text" 
                required
                placeholder="Ex: Leite Condensado" 
                value={form.name} 
                onChange={e => setForm({ ...form, name: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-xs text-slate-200 focus:outline-none focus:border-rose-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Unidade</label>
              <select 
                value={form.unit} 
                onChange={e => setForm({ ...form, unit: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-xs text-slate-200 focus:outline-none focus:border-rose-500 cursor-pointer"
              >
                <option value="g">Grama (g)</option>
                <option value="kg">Quilo (kg)</option>
                <option value="ml">Mililitro (ml)</option>
                <option value="l">Litro (l)</option>
                <option value="un">Unidade (un)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Qtd. Atual</label>
              <input 
                type="number" 
                step="any"
                placeholder="0" 
                value={form.stock_quantity} 
                onChange={e => setForm({ ...form, stock_quantity: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-xs text-slate-200 focus:outline-none focus:border-rose-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Qtd. Mínima</label>
              <input 
                type="number" 
                step="any"
                placeholder="0" 
                value={form.min_stock} 
                onChange={e => setForm({ ...form, min_stock: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-xs text-slate-200 focus:outline-none focus:border-rose-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Custo (R$)</label>
              <input 
                type="number" 
                step="0.01" 
                placeholder="0.00" 
                value={form.cost_price} 
                onChange={e => setForm({ ...form, cost_price: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-xs text-slate-200 focus:outline-none focus:border-rose-500"
              />
            </div>

            <div className="md:col-span-6 flex justify-end gap-2 pt-2">
              {editingId && (
                <button 
                  type="button" 
                  onClick={handleCancelEdit}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium rounded transition cursor-pointer"
                >
                  Cancelar
                </button>
              )}
              <button 
                type="submit" 
                disabled={isSubmitting}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-semibold rounded transition cursor-pointer"
              >
                {isSubmitting ? 'Salvando...' : editingId ? 'Atualizar Insumo' : '+ Adicionar Insumo'}
              </button>
            </div>
          </form>
        </div>

        {/* Lista de Insumos */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-lg">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500">Carregando insumos...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-800/80 text-slate-400 border-b border-slate-800 font-semibold uppercase tracking-wider">
                    <th className="p-3">Insumo</th>
                    <th className="p-3">Unidade</th>
                    <th className="p-3">Em Estoque</th>
                    <th className="p-3">Estoque Mínimo</th>
                    <th className="p-3">Custo Unitário</th>
                    <th className="p-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {ingredients.map((item) => {
                    const stock = Number(item.stock_quantity) || 0;
                    const minStock = Number(item.min_stock) || 0;
                    const isLow = stock <= minStock;

                    return (
                      <tr key={item.id} className="hover:bg-slate-800/40 transition">
                        <td className="p-3 font-semibold text-slate-200">{item.name}</td>
                        <td className="p-3 text-slate-400">{item.unit}</td>
                        <td className="p-3 font-bold">
                          <span className={isLow ? 'text-rose-400 flex items-center gap-1' : 'text-emerald-400'}>
                            {stock} {item.unit}
                            {isLow && <span className="text-[10px] bg-rose-950/80 border border-rose-800/50 px-1.5 py-0.5 rounded text-rose-300 font-normal">⚠️ Baixo</span>}
                          </span>
                        </td>
                        <td className="p-3 text-slate-400">{minStock} {item.unit}</td>
                        <td className="p-3 text-slate-300">R$ {Number(item.cost_price || 0).toFixed(2)}</td>
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button 
                              type="button"
                              onClick={() => handleEdit(item)}
                              className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-xs transition cursor-pointer"
                              title="Editar"
                            >
                              ✏️
                            </button>
                            <button 
                              type="button"
                              onClick={() => handleDelete(item.id, item.name)}
                              className="px-2.5 py-1 bg-rose-950/60 hover:bg-rose-900 border border-rose-800/50 text-rose-300 rounded text-xs transition cursor-pointer"
                              title="Excluir"
                            >
                              🗑️
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {ingredients.length === 0 && (
                    <tr>
                      <td colSpan="6" className="p-6 text-center text-slate-500">
                        Nenhum insumo cadastrado no estoque.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
