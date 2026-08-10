import { useState, useEffect } from 'react';

export default function ProductsModal({ onClose }) {
  const [products, setProducts] = useState([]);
  const [editingId, setEditingId] = useState(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [cascas, setCascas] = useState(1);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');

  // 🧪 Estados para Ficha Técnica / Receita
  const [selectedProductForRecipe, setSelectedProductForRecipe] = useState(null);
  const [allIngredients, setAllIngredients] = useState([]);
  const [productIngredients, setProductIngredients] = useState([]);
  const [selectedIngredientId, setSelectedIngredientId] = useState('');
  const [ingredientQuantity, setIngredientQuantity] = useState('');

  // Helper para formatar valores monetários/numéricos com segurança
  const parseNumberSafely = (val) => {
    if (val === undefined || val === null || val === '') return 0;
    if (typeof val === 'number') return val;
    const cleaned = String(val).replace(/\./g, '').replace(',', '.').replace(/[^0-9.-]/g, '');
    const parsed = parseFloat(cleaned);
    return isNaN(parsed) ? 0 : parsed;
  };

  const loadProducts = async () => {
    try {
      const r = await fetch('/api/board/products', { credentials: 'include' });
      if (r.ok) {
        const data = await r.json();
        setProducts(data || []);
      }
    } catch (err) {
      console.error('Erro ao buscar produtos:', err);
    }
  };

  const loadAllIngredients = async () => {
    try {
      const r = await fetch('/api/ingredients', { credentials: 'include' });
      if (r.ok) {
        const data = await r.json();
        setAllIngredients(data || []);
      }
    } catch (err) {
      console.error('Erro ao carregar insumos:', err);
    }
  };

  const loadRecipe = async (productId) => {
    try {
      const r = await fetch(`/api/product-ingredients/${productId}`, { credentials: 'include' });
      if (r.ok) {
        const data = await r.json();
        setProductIngredients(data || []);
      }
    } catch (err) {
      console.error('Erro ao carregar ficha técnica:', err);
    }
  };

  useEffect(() => {
    loadProducts();
    loadAllIngredients();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setPrice('');
    setCascas(1);
    setImageFile(null);
    setImagePreview('');
  };

  const handleEditClick = (product) => {
    setEditingId(product.id);
    setName(product.name || '');
    setDescription(product.description || '');
    setPrice(product.price || '');
    setCascas(product.cascas || 1);
    setImageFile(null);
    setImagePreview(product.image_url || '');
  };

  const handleOpenRecipe = (product) => {
    setSelectedProductForRecipe(product);
    loadRecipe(product.id);
  };

  const handleAddIngredientToRecipe = async (e) => {
    e.preventDefault();
    if (!selectedIngredientId || !ingredientQuantity) return;

    try {
      const r = await fetch(`/api/product-ingredients/${selectedProductForRecipe.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          ingredient_id: selectedIngredientId,
          quantity: parseNumberSafely(ingredientQuantity)
        })
      });

      if (r.ok) {
        setSelectedIngredientId('');
        setIngredientQuantity('');
        loadRecipe(selectedProductForRecipe.id);
      }
    } catch (err) {
      console.error('Erro ao adicionar insumo à receita:', err);
    }
  };

  const handleRemoveIngredientFromRecipe = async (id) => {
    try {
      const r = await fetch(`/api/product-ingredients/${id}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      if (r.ok) {
        loadRecipe(selectedProductForRecipe.id);
      }
    } catch (err) {
      console.error('Erro ao remover insumo:', err);
    }
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/jpg'].includes(file.type)) {
      alert('Por favor, selecione apenas arquivos PNG ou JPEG.');
      return;
    }

    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const numericPrice = parseNumberSafely(price);
    const numericCascas = parseNumberSafely(cascas) || 1;

    const isEdit = Boolean(editingId);
    const url = isEdit ? `/api/board/products/${editingId}` : '/api/board/products';
    const method = isEdit ? 'PUT' : 'POST';

    let requestOptions = { method, credentials: 'include' };

    // Se houver foto selecionada, envia via FormData
    if (imageFile) {
      const formData = new FormData();
      formData.append('name', name);
      formData.append('description', description);
      formData.append('price', numericPrice);
      formData.append('cascas', numericCascas);
      formData.append('image', imageFile);
      requestOptions.body = formData;
    } else {
      // Caso não haja foto, envia como JSON tradicional (evita erro se a API não usar Multer)
      requestOptions.headers = { 'Content-Type': 'application/json' };
      requestOptions.body = JSON.stringify({
        name,
        description,
        price: numericPrice,
        cascas: numericCascas
      });
    }

    try {
      const r = await fetch(url, requestOptions);

      if (r.ok) {
        resetForm();
        loadProducts();
      } else {
        const errData = await r.json().catch(() => ({}));
        alert(errData.error || errData.message || `Erro ao ${isEdit ? 'atualizar' : 'cadastrar'} produto (Status ${r.status})`);
      }
    } catch (err) {
      console.error(`Erro ao ${isEdit ? 'atualizar' : 'cadastrar'} produto:`, err);
      alert('Erro de conexão ao salvar produto. Verifique o servidor.');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Deseja realmente remover este produto?')) return;
    try {
      const r = await fetch(`/api/board/products/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (r.ok) {
        if (editingId === id) resetForm();
        loadProducts();
      }
    } catch (err) {
      console.error('Erro ao deletar produto:', err);
    }
  };

  // Cálculo do Custo Total de Produção
  const totalRecipeCost = productIngredients.reduce((acc, curr) => {
    const cost = parseNumberSafely(curr.cost_price ?? curr.unit_cost ?? 0);
    return acc + (cost * parseNumberSafely(curr.quantity));
  }, 0);

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1100 }}>
      <div style={{ background: '#1e1e24', width: '900px', height: '85vh', borderRadius: '12px', border: '1px solid #2d2d35', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        
        {/* Cabeçalho */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px', borderBottom: '1px solid #2d2d35' }}>
          <h2 style={{ margin: 0, color: '#fff' }}>
            {selectedProductForRecipe ? `🧪 Ficha Técnica — ${selectedProductForRecipe.name}` : 'Gerenciamento de Produtos / Sabores'}
          </h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#9ca3af', fontSize: '20px', cursor: 'pointer' }}>✕</button>
        </div>

        {/* Modal Secundário / Área da Ficha Técnica */}
        {selectedProductForRecipe ? (
          <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '20px', flex: 1, overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#27272a', padding: '15px', borderRadius: '8px' }}>
              <div>
                <button type="button" onClick={() => setSelectedProductForRecipe(null)} style={{ background: '#3f3f46', border: 'none', color: '#fff', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', marginBottom: '8px' }}>
                  ← Voltar para lista de produtos
                </button>
                <div style={{ color: '#fff', fontWeight: 'bold' }}>Preço de Venda: R$ {parseNumberSafely(selectedProductForRecipe.price).toFixed(2)}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '12px', color: '#9ca3af' }}>CUSTO TOTAL DE INSUMOS</div>
                <div style={{ fontSize: '20px', fontWeight: 'bold', color: '#ef4444' }}>R$ {totalRecipeCost.toFixed(2)}</div>
                <div style={{ fontSize: '11px', color: '#10b981', marginTop: '2px' }}>
                  Lucro Est.: R$ {(parseNumberSafely(selectedProductForRecipe.price) - totalRecipeCost).toFixed(2)}
                </div>
              </div>
            </div>

            {/* Adicionar Insumo */}
            <form onSubmit={handleAddIngredientToRecipe} style={{ display: 'flex', gap: '10px', background: '#18181b', padding: '15px', borderRadius: '8px', border: '1px solid #27272a' }}>
              <select value={selectedIngredientId} onChange={(e) => setSelectedIngredientId(e.target.value)} required style={{ flex: 1, padding: '8px', background: '#27272a', color: '#fff', border: '1px solid #3f3f46', borderRadius: '6px' }}>
                <option value="">Selecione um Insumo...</option>
                {allIngredients.map(ing => (
                  <option key={ing.id} value={ing.id}>{ing.name} ({ing.unit}) — R$ {parseNumberSafely(ing.cost_price ?? ing.unit_cost ?? 0).toFixed(2)}/{ing.unit}</option>
                ))}
              </select>

              <input type="number" step="0.01" value={ingredientQuantity} onChange={(e) => setIngredientQuantity(e.target.value)} placeholder="Qtd usada" required style={{ width: '120px', padding: '8px', background: '#27272a', color: '#fff', border: '1px solid #3f3f46', borderRadius: '6px' }} />

              <button type="submit" style={{ background: '#e11d48', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}>
                + Adicionar Insumo
              </button>
            </form>

            {/* Tabela de Insumos da Receita */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <h4 style={{ margin: '10px 0 5px 0', color: '#fff' }}>Insumos da Receita ({productIngredients.length})</h4>
              {productIngredients.map((item) => {
                const itemCost = parseNumberSafely(item.cost_price ?? item.unit_cost ?? 0) * parseNumberSafely(item.quantity);
                return (
                  <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#27272a', padding: '12px', borderRadius: '6px' }}>
                    <div>
                      <div style={{ color: '#fff', fontWeight: 'bold' }}>{item.name}</div>
                      <div style={{ fontSize: '12px', color: '#9ca3af' }}>Qtd: {item.quantity} {item.unit}</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                      <span style={{ color: '#ef4444', fontWeight: 'bold' }}>R$ {itemCost.toFixed(2)}</span>
                      <button type="button" onClick={() => handleRemoveIngredientFromRecipe(item.id)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}>🗑️</button>
                    </div>
                  </div>
                );
              })}
              {productIngredients.length === 0 && (
                <div style={{ textAlign: 'center', color: '#71717a', padding: '20px' }}>Nenhum insumo vinculado a este produto ainda.</div>
              )}
            </div>
          </div>
        ) : (
          /* Tela Normal de Produtos */
          <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
            
            {/* Formulário (Esquerda) */}
            <form onSubmit={handleSubmit} style={{ width: '40%', padding: '20px', borderRight: '1px solid #2d2d35', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, color: editingId ? '#38bdf8' : '#ec4899', fontSize: '16px' }}>
                  {editingId ? 'Editar Produto' : 'Novo Produto'}
                </h3>
                {editingId && (
                  <button type="button" onClick={resetForm} style={{ background: 'none', border: 'none', color: '#9ca3af', fontSize: '11px', cursor: 'pointer', textDecoration: 'underline' }}>
                    Cancelar Edição
                  </button>
                )}
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11px', color: '#9ca3af', marginBottom: '5px' }}>NOME DO PRODUTO / SABOR *</label>
                <input required type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Kinder Bueno Especial" style={{ width: '100%', padding: '8px', background: '#2d2d30', border: '1px solid #4b5563', color: '#fff', borderRadius: '6px' }} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11px', color: '#9ca3af', marginBottom: '5px' }}>PREÇO DE VENDA (R$) *</label>
                <input required type="text" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0.00" style={{ width: '100%', padding: '8px', background: '#2d2d30', border: '1px solid #4b5563', color: '#fff', borderRadius: '6px' }} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11px', color: '#9ca3af', marginBottom: '5px' }}>OPÇÃO DE CASCA</label>
                <select value={cascas} onChange={(e) => setCascas(Number(e.target.value))} style={{ width: '100%', padding: '8px', background: '#2d2d30', border: '1px solid #4b5563', color: '#fff', borderRadius: '6px' }}>
                  <option value={1}>1 Casca</option>
                  <option value={2}>2 Cascas (Recheio duplo)</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11px', color: '#9ca3af', marginBottom: '5px' }}>FOTO DO PRODUTO (PNG, JPEG)</label>
                <input type="file" accept="image/png, image/jpeg" onChange={handleImageChange} style={{ fontSize: '12px', color: '#9ca3af' }} />
                {imagePreview && (
                  <img src={imagePreview} alt="Preview" style={{ marginTop: '10px', width: '100px', height: '100px', objectFit: 'cover', borderRadius: '6px', border: '1px solid #4b5563' }} />
                )}
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11px', color: '#9ca3af', marginBottom: '5px' }}>DESCRIÇÃO DO PRODUTO</label>
                <textarea rows="3" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Detalhes..." style={{ width: '100%', padding: '8px', background: '#2d2d30', border: '1px solid #4b5563', color: '#fff', borderRadius: '6px', resize: 'none' }}></textarea>
              </div>

              <button type="submit" style={{ background: editingId ? '#0284c7' : '#ec4899', color: '#fff', border: 'none', padding: '10px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}>
                {editingId ? 'Salvar Alterações' : 'Cadastrar Produto'}
              </button>
            </form>

            {/* Lista (Direita) */}
            <div style={{ width: '60%', padding: '20px', overflowY: 'auto' }}>
              <h3 style={{ margin: '0 0 15px 0', color: '#fff', fontSize: '16px' }}>Produtos Cadastrados ({products.length})</h3>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {products.map((p) => (
                  <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '15px', background: editingId === p.id ? '#1e293b' : '#222227', padding: '12px', borderRadius: '8px', border: editingId === p.id ? '1px solid #38bdf8' : '1px solid #2d2d35' }}>
                    
                    {p.image_url ? (
                      <img src={p.image_url} alt={p.name} style={{ width: '50px', height: '50px', objectFit: 'cover', borderRadius: '6px' }} />
                    ) : (
                      <div style={{ width: '50px', height: '50px', background: '#374151', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>🍫</div>
                    )}

                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 'bold', color: '#fff' }}>{p.name}</div>
                      <div style={{ fontSize: '12px', color: '#9ca3af' }}>{p.description || 'Sem descrição'}</div>
                      <div style={{ display: 'flex', gap: '10px', marginTop: '4px', fontSize: '11px' }}>
                        <span style={{ color: '#ec4899', fontWeight: 'bold' }}>R$ {parseNumberSafely(p.price).toFixed(2)}</span>
                        <span style={{ color: '#38bdf8' }}>{p.cascas} {p.cascas === 1 ? 'Casca' : 'Cascas'}</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <button type="button" onClick={() => handleOpenRecipe(p)} title="Ficha Técnica / Insumos" style={{ background: '#374151', border: '1px solid #4b5563', color: '#fff', padding: '4px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}>
                        🧪 Receita
                      </button>
                      <button type="button" onClick={() => handleEditClick(p)} title="Editar produto" style={{ background: 'transparent', border: 'none', color: '#38bdf8', cursor: 'pointer', fontSize: '16px' }}>
                        ✏️
                      </button>
                      <button type="button" onClick={() => handleDelete(p.id)} title="Excluir produto" style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '16px' }}>
                        🗑️
                      </button>
                    </div>
                  </div>
                ))}

                {products.length === 0 && (
                  <div style={{ textAlign: 'center', color: '#9ca3af', padding: '40px' }}>Nenhum produto cadastrado ainda.</div>
                )}
              </div>
            </div>

          </div>
        )}

      </div>
    </div>
  );
}
