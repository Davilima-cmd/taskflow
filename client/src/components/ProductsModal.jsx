import { useState, useEffect } from 'react';

export default function ProductsModal({ onClose }) {
  const [products, setProducts] = useState([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [cascas, setCascas] = useState(1);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');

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

  useEffect(() => {
    loadProducts();
  }, []);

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

    const formData = new FormData();
    formData.append('name', name);
    formData.append('description', description);
    formData.append('price', Number(price));
    formData.append('cascas', Number(cascas));
    if (imageFile) {
      formData.append('image', imageFile);
    }

    try {
      const r = await fetch('/api/board/products', {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });

      if (r.ok) {
        setName('');
        setDescription('');
        setPrice('');
        setCascas(1);
        setImageFile(null);
        setImagePreview('');
        loadProducts();
      } else {
        const errData = await r.json();
        alert(errData.error || 'Erro ao cadastrar produto');
      }
    } catch (err) {
      console.error('Erro ao cadastrar produto:', err);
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
        loadProducts();
      }
    } catch (err) {
      console.error('Erro ao deletar produto:', err);
    }
  };

  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1100 }}>
      <div style={{ background: '#1e1e24', width: '850px', height: '80vh', borderRadius: '12px', border: '1px solid #2d2d35', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        
        {/* Cabeçalho */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px', borderBottom: '1px solid #2d2d35' }}>
          <h2 style={{ margin: 0, color: '#fff' }}>Cadastro de Produtos / Sabores</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#9ca3af', fontSize: '20px', cursor: 'pointer' }}>✕</button>
        </div>

        <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
          
          {/* Formulário (Esquerda) */}
          <form onSubmit={handleSubmit} style={{ width: '40%', padding: '20px', borderRight: '1px solid #2d2d35', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '15px' }}>
            <h3 style={{ margin: '0 0 10px 0', color: '#ec4899', fontSize: '16px' }}>Novo Produto</h3>

            <div>
              <label style={{ display: 'block', fontSize: '11px', color: '#9ca3af', marginBottom: '5px' }}>NOME DO PRODUTO / SABOR</label>
              <input required type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Kinder Bueno Especial" style={{ width: '100%', padding: '8px', background: '#2d2d30', border: '1px solid #4b5563', color: '#fff', borderRadius: '6px' }} />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', color: '#9ca3af', marginBottom: '5px' }}>PREÇO DE VENDA (R$)</label>
              <input required type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0.00" style={{ width: '100%', padding: '8px', background: '#2d2d30', border: '1px solid #4b5563', color: '#fff', borderRadius: '6px' }} />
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

            <button type="submit" style={{ background: '#ec4899', color: '#fff', border: 'none', padding: '10px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}>
              Cadastrar Produto
            </button>
          </form>

          {/* Lista (Direita) */}
          <div style={{ width: '60%', padding: '20px', overflowY: 'auto' }}>
            <h3 style={{ margin: '0 0 15px 0', color: '#fff', fontSize: '16px' }}>Produtos Cadastrados ({products.length})</h3>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {products.map((p) => (
                <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '15px', background: '#222227', padding: '12px', borderRadius: '8px', border: '1px solid #2d2d35' }}>
                  
                  {p.image_url ? (
                    <img src={p.image_url} alt={p.name} style={{ width: '50px', height: '50px', objectFit: 'cover', borderRadius: '6px' }} />
                  ) : (
                    <div style={{ width: '50px', height: '50px', background: '#374151', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>🍫</div>
                  )}

                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 'bold', color: '#fff' }}>{p.name}</div>
                    <div style={{ fontSize: '12px', color: '#9ca3af' }}>{p.description || 'Sem descrição'}</div>
                    <div style={{ display: 'flex', gap: '10px', marginTop: '4px', fontSize: '11px' }}>
                      <span style={{ color: '#ec4899', fontWeight: 'bold' }}>R$ {Number(p.price).toFixed(2)}</span>
                      <span style={{ color: '#38bdf8' }}>{p.cascas} {p.cascas === 1 ? 'Casca' : 'Cascas'}</span>
                    </div>
                  </div>

                  <button type="button" onClick={() => handleDelete(p.id)} style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '16px' }}>
                    🗑️
                  </button>
                </div>
              ))}

              {products.length === 0 && (
                <div style={{ textAlign: 'center', color: '#9ca3af', padding: '40px' }}>Nenhum produto cadastrado ainda.</div>
              )}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
