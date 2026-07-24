import React, { useState, useEffect } from 'react';
import axios from 'axios';
import RecipeModal from '../components/RecipeModal'; // Modal de Ficha Técnica / Receita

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
  const [image, setImage] = useState('');

  // Carrega produtos
  const fetchProducts = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/api/products');
      setProducts(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Erro ao buscar produtos:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  // Manipulação do Upload da Foto (converte para Base64 para persistir)
  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      alert('A imagem deve ter no máximo 5MB.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setImage(reader.result); // Salva a imagem convertida
    };
    reader.readAsDataURL(file);
  };

  const handleOpenForm = (prod = null) => {
    if (prod) {
      setEditingProduct(prod);
      setName(prod.name || '');
      setCategory(prod.category || '');
      setPrice(prod.price || '');
      setImage(prod.image || prod.image_url || '');
    } else {
      setEditingProduct(null);
      setName('');
      setCategory('');
      setPrice('');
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
      name,
      category,
      price: parseFloat(price),
      image // Imagem em Base64 para ficar salva no banco
    };

    try {
      if (editingProduct) {
        await axios.put(`/api/products/${editingProduct.id}`, payload);
      } else {
        await axios.post('/api/products', payload);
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
      await axios.delete(`/api/products/${id}`);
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
      <div className="page-header">
        <div>
          <h1 className="page-title">🍓 Catálogo de Produtos</h1>
          <p className="page-subtitle">Gerencie os produtos, preços e fotos da Red'elicias</p>
        </div>

        <button onClick={() => handleOpenForm()} className="btn">
          <span style={{ fontSize: '18px', lineHeight: 1 }}>+</span> Novo Produto
        </button>
      </div>

      {/* Formulário Inline / Expansível */}
      {isFormOpen && (
        <div className="card" style={{ marginBottom: '24px', padding: '20px' }}>
          <h2 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '16px', color: 'var(--accent)' }}>
            {editingProduct ? '✏️ Editar Produto' : '✨ Cadastrar Novo Produto'}
          </h2>

          <form onSubmit={handleSave} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', alignItems: 'end' }}>
            <div className="field">
              <label style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>Nome do Produto</label>
              <input 
                type="text" 
                placeholder="Ex: Torta de Morango Specia"
                value={name} 
                onChange={(e) => setName(e.target.value)} 
              />
            </div>

            <div className="field">
              <label style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>Categoria</label>
              <input 
                type="text" 
                placeholder="Ex: Tortas, Doces, Bebidas"
                value={category} 
                onChange={(e) => setCategory(e.target.value)} 
              />
            </div>

            <div className="field">
              <label style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>Preço (R$)</label>
              <input 
                type="number" 
                step="0.01" 
                placeholder="0.00"
                value={price} 
                onChange={(e) => setPrice(e.target.value)} 
              />
            </div>

            <div className="field">
              <label style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>Foto do Produto</label>
              <input 
                type="file" 
                accept="image/*"
                onChange={handleImageUpload} 
                style={{ fontSize: '12px' }}
              />
            </div>

            {/* Prévia da Foto */}
            {image && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <img src={image} alt="Preview" style={{ width: '44px', height: '44px', borderRadius: '8px', objectFit: 'cover', border: '1px solid var(--glass-border)' }} />
                <button type="button" onClick={() => setImage('')} style={{ background: 'none', border: 'none', color: '#f43f5e', cursor: 'pointer', fontSize: '12px' }}>
                  Remover Foto
                </button>
              </div>
            )}

            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="submit" className="btn">Salvar</button>
              <button type="button" onClick={() => setIsFormOpen(false)} className="btn-ghost">Cancelar</button>
            </div>
          </form>
        </div>
      )}

      {/* Barra de Pesquisa */}
      <div style={{ marginBottom: '20px', maxWidth: '420px' }} className="field">
        <input 
          type="text" 
          placeholder="Pesquisar produto ou categoria..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {/* Tabela de Produtos */}
      <div className="card" style={{ overflowX: 'auto', padding: 0 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '650px' }}>
          <thead>
            <tr style={{ 
              borderBottom: '1px solid var(--glass-border)', 
              background: 'rgba(255, 255, 255, 0.02)',
              color: 'var(--ink-soft)',
              fontSize: '11px',
              textTransform: 'uppercase',
              letterSpacing: '0.05em'
            }}>
              <th style={{ padding: '16px' }}>Foto</th>
              <th style={{ padding: '16px' }}>Produto</th>
              <th style={{ padding: '16px' }}>Categoria</th>
              <th style={{ padding: '16px' }}>Preço</th>
              <th style={{ padding: '16px', textAlign: 'center' }}>Ações</th>
            </tr>
          </thead>
          <tbody style={{ fontSize: '13.5px' }}>
            {loading ? (
              <tr>
                <td colSpan="5" style={{ padding: '32px', textAlign: 'center', color: 'var(--ink-soft)' }}>
                  Carregando produtos...
                </td>
              </tr>
            ) : filteredProducts.length === 0 ? (
              <tr>
                <td colSpan="5" style={{ padding: '32px', textAlign: 'center', color: 'var(--ink-soft)' }}>
                  Nenhum produto cadastrado.
                </td>
              </tr>
            ) : (
              filteredProducts.map((p) => {
                const imgUrl = p.image || p.image_url;
                return (
                  <tr key={p.id} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.05)' }}>
                    {/* Foto do Produto */}
                    <td style={{ padding: '12px 16px' }}>
                      {imgUrl ? (
                        <img 
                          src={imgUrl} 
                          alt={p.name} 
                          style={{ width: '42px', height: '42px', borderRadius: '8px', objectFit: 'cover', border: '1px solid var(--glass-border)' }} 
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

                    {/* Nome */}
                    <td style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--ink)' }}>
                      {p.name}
                    </td>

                    {/* Categoria */}
                    <td style={{ padding: '12px 16px' }}>
                      <span style={{
                        padding: '4px 10px',
                        borderRadius: '8px',
                        fontSize: '11px',
                        fontWeight: 600,
                        background: 'rgba(255, 255, 255, 0.06)',
                        color: 'var(--ink-soft)',
                        border: '1px solid var(--glass-border)'
                      }}>
                        {p.category || 'Geral'}
                      </span>
                    </td>

                    {/* Preço */}
                    <td style={{ padding: '12px 16px', fontFamily: 'monospace', fontWeight: 700, color: '#34d399' }}>
                      R$ {Number(p.price || 0).toFixed(2)}
                    </td>

                    {/* Ações */}
                    <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                        {/* Botão de Ficha Técnica */}
                        <button 
                          onClick={() => setShowRecipeModal(p)} 
                          style={{
                            padding: '5px 10px',
                            fontSize: '12px',
                            borderRadius: 'var(--radius)',
                            border: '1px solid rgba(244, 63, 94, 0.4)',
                            background: 'rgba(244, 63, 94, 0.15)',
                            color: '#fda4af',
                            cursor: 'pointer'
                          }}
                        >
                          📖 Ficha Técnica
                        </button>

                        <button onClick={() => handleOpenForm(p)} className="btn-ghost" style={{ padding: '5px 10px', fontSize: '12px' }}>
                          ✏️ Editar
                        </button>
                        
                        <button 
                          onClick={() => handleDelete(p.id, p.name)}
                          style={{
                            padding: '5px 10px',
                            fontSize: '12px',
                            borderRadius: 'var(--radius)',
                            border: '1px solid rgba(239, 68, 68, 0.3)',
                            background: 'rgba(239, 68, 68, 0.15)',
                            color: '#fca5a5',
                            cursor: 'pointer'
                          }}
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

      {/* MODAL FICHA TÉCNICA / RECEITA */}
      {showRecipeModal && (
        <RecipeModal 
          product={showRecipeModal} 
          onClose={() => setShowRecipeModal(null)} 
        />
      )}
    </div>
  );
}
