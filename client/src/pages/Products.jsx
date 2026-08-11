import React, { useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import RecipeModal from '../components/RecipeModal';

export default function Products() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Estado para Ficha Técnica
  const [showRecipeModal, setShowRecipeModal] = useState(null);

  // Estado para criação/edição de produto
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [price, setPrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [stockQuantity, setStockQuantity] = useState('');
  const [minStock, setMinStock] = useState('');
  const [image, setImage] = useState('');

  // Carrega produtos
  const fetchProducts = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/products');
      setProducts(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erro ao buscar produtos:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  // Manipulação do Upload da Foto (converte para Base64)
  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      alert('A imagem deve ter no máximo 5MB.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setImage(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleOpenForm = (prod = null) => {
    if (prod) {
      setEditingProduct(prod);
      setName(prod.name || '');
      setCategory(prod.category || '');
      setPrice(prod.price || '');
      setCostPrice(prod.cost_price || '');
      setStockQuantity(prod.stock_quantity ?? '');
      setMinStock(prod.min_stock ?? '');
      setImage(prod.image || prod.image_url || '');
    } else {
      setEditingProduct(null);
      setName('');
      setCategory('');
      setPrice('');
      setCostPrice('');
      setStockQuantity('');
      setMinStock('');
      setImage('');
    }
    setIsFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim() || !price) {
      alert('Preencha pelo menos o nome e o preço do produto.');
      return;
    }

    const payload = {
      name: name.trim(),
      category: category.trim(),
      price: parseFloat(price),
      cost_price: costPrice ? parseFloat(costPrice) : 0,
      stock_quantity: stockQuantity !== '' ? parseInt(stockQuantity, 10) : 0,
      min_stock: minStock !== '' ? parseInt(minStock, 10) : 0,
      image
    };

    try {
      if (editingProduct) {
        await api.put(`/products/${editingProduct.id}`, payload);
      } else {
        await api.post('/products', payload);
      }
      setIsFormOpen(false);
      fetchProducts();
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao salvar produto.');
    }
  };

  const handleDelete = async (id, prodName) => {
    if (!window.confirm(`Deseja remover o produto "${prodName}"?`)) return;
    try {
      await api.delete(`/products/${id}`);
      fetchProducts();
    } catch (err) {
      alert('Erro ao excluir produto.');
    }
  };

  const filteredProducts = products.filter((p) => {
    const search = searchTerm.toLowerCase().trim();
    return (
      (p.name && p.name.toLowerCase().includes(search)) ||
      (p.category && p.category.toLowerCase().includes(search))
    );
  });

  return (
    <div style={{ padding: '8px 4px', color: 'var(--ink)' }}>
      {/* Cabeçalho */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <h1 className="page-title" style={{ fontSize: '24px', fontWeight: 'bold' }}>🍓 Catálogo de Produtos</h1>
          <p className="page-subtitle" style={{ opacity: 0.7 }}>Gerencie o catálogo, preços, custos de produção e fichas técnicas</p>
        </div>

        <button 
          type="button" 
          onClick={() => handleOpenForm()} 
          className="btn" 
          style={{ backgroundColor: '#e11d48', color: '#fff', border: 'none', padding: '10px 16px', borderRadius: '8px', cursor: 'pointer', fontWeight: '600' }}
        >
          + Novo Produto
        </button>
      </div>

      {/* Formulário Inline / Expansível */}
      {isFormOpen && (
        <div className="card" style={{ marginBottom: '24px', padding: '20px', background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '12px' }}>
          <h2 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '16px', color: '#f43f5e' }}>
            {editingProduct ? '✏️ Editar Produto' : '✨ Cadastrar Novo Produto'}
          </h2>

          <form onSubmit={handleSave} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', alignItems: 'end' }}>
            <div className="field">
              <label style={{ fontSize: '12px', opacity: 0.8, display: 'block', marginBottom: '4px' }}>Nome do Produto</label>
              <input 
                type="text" 
                placeholder="Ex: Torta de Morango Especial"
                value={name} 
                onChange={(e) => setName(e.target.value)} 
                style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(0,0,0,0.2)', color: '#fff' }}
              />
            </div>

            <div className="field">
              <label style={{ fontSize: '12px', opacity: 0.8, display: 'block', marginBottom: '4px' }}>Categoria</label>
              <input 
                type="text" 
                placeholder="Ex: Tortas, Doces, Bebidas"
                value={category} 
                onChange={(e) => setCategory(e.target.value)} 
                style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(0,0,0,0.2)', color: '#fff' }}
              />
            </div>

            <div className="field">
              <label style={{ fontSize: '12px', opacity: 0.8, display: 'block', marginBottom: '4px' }}>Preço Venda (R$)</label>
              <input 
                type="number" 
                step="0.01" 
                placeholder="0.00"
                value={price} 
                onChange={(e) => setPrice(e.target.value)} 
                style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(0,0,0,0.2)', color: '#fff' }}
              />
            </div>

            <div className="field">
              <label style={{ fontSize: '12px', opacity: 0.8, display: 'block', marginBottom: '4px' }}>Preço Custo (R$)</label>
              <input 
                type="number" 
                step="0.01" 
                placeholder="0.00"
                value={costPrice} 
                onChange={(e) => setCostPrice(e.target.value)} 
                style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(0,0,0,0.2)', color: '#fff' }}
              />
            </div>

            <div className="field">
              <label style={{ fontSize: '12px', opacity: 0.8, display: 'block', marginBottom: '4px' }}>Qtd. Estoque</label>
              <input 
                type="number" 
                placeholder="0"
                value={stockQuantity} 
                onChange={(e) => setStockQuantity(e.target.value)} 
                style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(0,0,0,0.2)', color: '#fff' }}
              />
            </div>

            <div className="field">
              <label style={{ fontSize: '12px', opacity: 0.8, display: 'block', marginBottom: '4px' }}>Foto do Produto</label>
              <input 
                type="file" 
                accept="image/*"
                onChange={handleImageUpload} 
                style={{ fontSize: '12px', width: '100%' }}
              />
            </div>

            {image && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <img src={image} alt="Preview" style={{ width: '40px', height: '40px', borderRadius: '6px', objectFit: 'cover' }} />
                <button type="button" onClick={() => setImage('')} style={{ background: 'none', border: 'none', color: '#f43f5e', cursor: 'pointer', fontSize: '12px' }}>
                  Remover
                </button>
              </div>
            )}

            <div style={{ display: 'flex', gap: '8px', gridColumn: '1 / -1', justifyContent: 'flex-end', marginTop: '10px' }}>
              <button type="button" onClick={() => setIsFormOpen(false)} className="btn-ghost" style={{ padding: '8px 16px', background: 'transparent', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', borderRadius: '6px', cursor: 'pointer' }}>
                Cancelar
              </button>
              <button type="submit" className="btn" style={{ padding: '8px 16px', background: '#e11d48', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: '600' }}>
                Salvar Produto
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Barra de Pesquisa */}
      <div style={{ marginBottom: '20px', maxWidth: '420px' }}>
        <input 
          type="text" 
          placeholder="Pesquisar produto ou categoria..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.03)', color: '#fff' }}
        />
      </div>

      {/* Tabela de Produtos */}
      <div className="card" style={{ overflowX: 'auto', padding: 0, background: 'rgba(255, 255, 255, 0.02)', border: '1px solid rgba(255, 255, 255, 0.06)', borderRadius: '12px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '700px' }}>
          <thead>
            <tr style={{ 
              borderBottom: '1px solid rgba(255, 255, 255, 0.08)', 
              background: 'rgba(255, 255, 255, 0.02)',
              opacity: 0.7,
              fontSize: '11px',
              textTransform: 'uppercase',
              letterSpacing: '0.05em'
            }}>
              <th style={{ padding: '16px' }}>Foto</th>
              <th style={{ padding: '16px' }}>Produto</th>
              <th style={{ padding: '16px' }}>Categoria</th>
              <th style={{ padding: '16px' }}>Custo</th>
              <th style={{ padding: '16px' }}>Venda</th>
              <th style={{ padding: '16px' }}>Estoque</th>
              <th style={{ padding: '16px', textAlign: 'center' }}>Ações</th>
            </tr>
          </thead>
          <tbody style={{ fontSize: '13.5px' }}>
            {loading ? (
              <tr>
                <td colSpan="7" style={{ padding: '32px', textAlign: 'center', opacity: 0.6 }}>
                  Carregando produtos...
                </td>
              </tr>
            ) : filteredProducts.length === 0 ? (
              <tr>
                <td colSpan="7" style={{ padding: '32px', textAlign: 'center', opacity: 0.6 }}>
                  Nenhum produto cadastrado.
                </td>
              </tr>
            ) : (
              filteredProducts.map((p) => {
                const imgUrl = p.image || p.image_url;
                const cost = Number(p.cost_price || 0);
                const priceVal = Number(p.price || 0);
                const margin = priceVal > 0 && cost > 0 ? (((priceVal - cost) / priceVal) * 100).toFixed(0) : null;
                const isLowStock = (p.stock_quantity || 0) <= (p.min_stock || 0) && (p.min_stock || 0) > 0;

                return (
                  <tr key={p.id} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.04)' }}>
                    <td style={{ padding: '12px 16px' }}>
                      {imgUrl ? (
                        <img 
                          src={imgUrl} 
                          alt={p.name} 
                          style={{ width: '42px', height: '42px', borderRadius: '8px', objectFit: 'cover' }} 
                        />
                      ) : (
                        <div style={{ 
                          width: '42px', 
                          height: '42px', 
                          borderRadius: '8px', 
                          background: 'rgba(255,255,255,0.05)', 
                          display: 'flex', 
                          alignItems: 'center', 
                          justifyContent: 'center',
                          fontSize: '18px'
                        }}>
                          🍰
                        </div>
                      )}
                    </td>

                    <td style={{ padding: '12px 16px', fontWeight: 600 }}>
                      {p.name}
                      {margin && (
                        <span style={{ display: 'block', fontSize: '10px', color: '#10b981', fontWeight: 'normal' }}>
                          Margem: ~{margin}%
                        </span>
                      )}
                    </td>

                    <td style={{ padding: '12px 16px' }}>
                      <span style={{
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontSize: '11px',
                        background: 'rgba(255, 255, 255, 0.06)',
                        border: '1px solid rgba(255, 255, 255, 0.08)'
                      }}>
                        {p.category || 'Geral'}
                      </span>
                    </td>

                    <td style={{ padding: '12px 16px', opacity: 0.7 }}>
                      R$ {cost.toFixed(2)}
                    </td>

                    <td style={{ padding: '12px 16px', fontWeight: 700, color: '#10b981' }}>
                      R$ {priceVal.toFixed(2)}
                    </td>

                    <td style={{ padding: '12px 16px' }}>
                      <span style={{
                        color: isLowStock ? '#ef4444' : 'inherit',
                        fontWeight: isLowStock ? 'bold' : 'normal'
                      }}>
                        {p.stock_quantity ?? 0} un
                      </span>
                    </td>

                    <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                      <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                        <button 
                          type="button"
                          onClick={() => setShowRecipeModal(p)} 
                          style={{
                            padding: '5px 10px',
                            fontSize: '12px',
                            borderRadius: '6px',
                            border: '1px solid rgba(244, 63, 94, 0.4)',
                            background: 'rgba(244, 63, 94, 0.15)',
                            color: '#fda4af',
                            cursor: 'pointer'
                          }}
                        >
                          📖 Ficha Técnica
                        </button>

                        <button 
                          type="button"
                          onClick={() => handleOpenForm(p)} 
                          style={{
                            padding: '5px 10px',
                            fontSize: '12px',
                            borderRadius: '6px',
                            border: '1px solid rgba(255, 255, 255, 0.2)',
                            background: 'transparent',
                            color: '#fff',
                            cursor: 'pointer'
                          }}
                        >
                          ✏️
                        </button>
                        
                        <button 
                          type="button"
                          onClick={() => handleDelete(p.id, p.name)}
                          style={{
                            padding: '5px 10px',
                            fontSize: '12px',
                            borderRadius: '6px',
                            border: '1px solid rgba(239, 68, 68, 0.3)',
                            background: 'rgba(239, 68, 68, 0.15)',
                            color: '#fca5a5',
                            cursor: 'pointer'
                          }}
                        >
                          🗑️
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

      {/* MODAL FICHA TÉCNICA / RECEITA */}
      {showRecipeModal && (
        <RecipeModal 
          product={showRecipeModal} 
          onClose={() => setShowRecipeModal(null)} 
          onSave={fetchProducts}
        />
      )}
    </div>
  );
}
