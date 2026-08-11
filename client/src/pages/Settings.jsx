import React, { useState, useEffect, useCallback } from 'react';

const DEFAULT_SETTINGS = {
  storeName: "RED'ELICIAS",
  autoRefreshInterval: '30',
  enableSoundNotifications: true,
  enableOrderAlerts: true,
  defaultKanbanColumn: 'Pendente'
};

export default function Settings() {
  // Carrega as configurações do localStorage na inicialização
  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('taskflow_settings');
      return saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const [savedSuccess, setSavedSuccess] = useState(false);

  // Estados do Catálogo de Produtos
  const [products, setProducts] = useState([]);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);

  // Estados do formulário de produto
  const [prodName, setProdName] = useState('');
  const [prodDescription, setProdDescription] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodCascas, setProdCascas] = useState('1');
  const [prodImage, setProdImage] = useState(null);
  const [isSubmittingProd, setIsSubmittingProd] = useState(false);

  // Carrega a lista de produtos do backend
  const loadProducts = useCallback(async () => {
    try {
      const res = await fetch('/api/board/products', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setProducts(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('❌ Erro ao carregar produtos:', err);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  // Salva configurações gerais no localStorage
  const handleSubmitSettings = (e) => {
    e.preventDefault();
    try {
      localStorage.setItem('taskflow_settings', JSON.stringify(settings));
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err) {
      console.error('Erro ao salvar no localStorage:', err);
    }
  };

  // Abre modal para criar novo produto
  const handleOpenCreateModal = () => {
    setEditingProduct(null);
    setProdName('');
    setProdDescription('');
    setProdPrice('');
    setProdCascas('1');
    setProdImage(null);
    setIsProductModalOpen(true);
  };

  // Abre modal para editar produto existente
  const handleOpenEditModal = (prod) => {
    setEditingProduct(prod);
    setProdName(prod.name || '');
    setProdDescription(prod.description || '');
    setProdPrice(prod.price || '');
    setProdCascas(prod.cascas ? String(prod.cascas) : '1');
    setProdImage(null);
    setIsProductModalOpen(true);
  };

  // Salvar Produto (Criar ou Atualizar)
  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (isSubmittingProd) return;

    setIsSubmittingProd(true);

    const formData = new FormData();
    formData.append('name', prodName.trim());
    formData.append('description', prodDescription.trim());
    formData.append('price', prodPrice);
    formData.append('cascas', prodCascas);
    if (prodImage) {
      formData.append('image', prodImage);
    }

    const url = editingProduct 
      ? `/api/board/products/${editingProduct.id}` 
      : '/api/board/products';
    const method = editingProduct ? 'PUT' : 'POST';

    try {
      const res = await fetch(url, {
        method,
        body: formData,
        credentials: 'include'
      });

      if (res.ok) {
        setIsProductModalOpen(false);
        loadProducts();
      } else {
        const errData = await res.json().catch(() => ({}));
        alert(errData.message || 'Erro ao salvar produto.');
      }
    } catch (err) {
      console.error('❌ Erro ao salvar produto:', err);
      alert('Erro de conexão ao salvar produto.');
    } finally {
      setIsSubmittingProd(false);
    }
  };

  // Excluir Produto
  const handleDeleteProduct = async (id, name) => {
    if (!window.confirm(`Tem certeza que deseja excluir o produto "${name}"?`)) return;

    try {
      const res = await fetch(`/api/board/products/${id}`, {
        method: 'DELETE',
        credentials: 'include'
      });

      if (res.ok) {
        loadProducts();
      } else {
        alert('Erro ao excluir produto.');
      }
    } catch (err) {
      console.error('❌ Erro ao excluir produto:', err);
      alert('Erro de conexão ao excluir produto.');
    }
  };

  return (
    <div className="p-6 bg-slate-950 min-h-screen text-slate-100 font-sans">
      
      {/* Cabeçalho */}
      <div className="border-b border-slate-800 pb-4 mb-6">
        <h1 className="text-xl font-bold text-indigo-400">CONFIGURAÇÕES DO SISTEMA</h1>
        <p className="text-xs text-slate-500">Gerencie as preferências gerais, comportamento e catálogo de produtos do TaskFlow</p>
      </div>

      {/* Alerta de Sucesso */}
      {savedSuccess && (
        <div className="mb-6 p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm rounded-lg flex items-center gap-2">
          <span>✓</span> Configurações salvas com sucesso!
        </div>
      )}

      <div className="max-w-4xl space-y-8">
        
        {/* Formulário de Configurações Gerais */}
        <form onSubmit={handleSubmitSettings} className="space-y-6">
          
          {/* Seção 1: Dados da Loja */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider border-b border-slate-800 pb-2">
              🏬 Identificação da Unidade
            </h2>

            <div>
              <label htmlFor="store-name" className="block text-xs font-medium text-slate-400 mb-1">
                Nome do Estabelecimento / Loja
              </label>
              <input 
                id="store-name"
                type="text" 
                className="w-full bg-slate-800 border border-slate-700 rounded p-2.5 text-sm focus:outline-none focus:border-indigo-500 text-slate-200"
                value={settings.storeName}
                onChange={e => setSettings(prev => ({ ...prev, storeName: e.target.value }))}
              />
            </div>
          </div>

          {/* Seção 2: Comportamento do Kanban */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider border-b border-slate-800 pb-2">
              📋 Preferências do Kanban
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="default-kanban" className="block text-xs font-medium text-slate-400 mb-1">
                  Coluna inicial de novos pedidos
                </label>
                <select 
                  id="default-kanban"
                  className="w-full bg-slate-800 border border-slate-700 rounded p-2.5 text-sm focus:outline-none focus:border-indigo-500 text-slate-200"
                  value={settings.defaultKanbanColumn}
                  onChange={e => setSettings(prev => ({ ...prev, defaultKanbanColumn: e.target.value }))}
                >
                  <option value="Pendente">Pendente</option>
                  <option value="Em Produção">Em Produção</option>
                  <option value="Aguardando">Aguardando</option>
                </select>
              </div>

              <div>
                <label htmlFor="auto-refresh" className="block text-xs font-medium text-slate-400 mb-1">
                  Atualização automática do Quadro
                </label>
                <select 
                  id="auto-refresh"
                  className="w-full bg-slate-800 border border-slate-700 rounded p-2.5 text-sm focus:outline-none focus:border-indigo-500 text-slate-200"
                  value={settings.autoRefreshInterval}
                  onChange={e => setSettings(prev => ({ ...prev, autoRefreshInterval: e.target.value }))}
                >
                  <option value="0">Desativado</option>
                  <option value="15">A cada 15 segundos</option>
                  <option value="30">A cada 30 segundos</option>
                  <option value="60">A cada 1 minuto</option>
                </select>
              </div>
            </div>
          </div>

          {/* Seção 3: Alertas e Notificações */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider border-b border-slate-800 pb-2">
              🔔 Alertas e Notificações
            </h2>

            <div className="space-y-3">
              <label className="flex items-center gap-3 cursor-pointer">
                <input 
                  type="checkbox" 
                  className="w-4 h-4 text-indigo-600 bg-slate-800 border-slate-700 rounded focus:ring-indigo-500"
                  checked={settings.enableSoundNotifications}
                  onChange={e => setSettings(prev => ({ ...prev, enableSoundNotifications: e.target.checked }))}
                />
                <span className="text-sm text-slate-300">Tocar alerta sonoro ao receber novos pedidos</span>
              </label>

              <label className="flex items-center gap-3 cursor-pointer">
                <input 
                  type="checkbox" 
                  className="w-4 h-4 text-indigo-600 bg-slate-800 border-slate-700 rounded focus:ring-indigo-500"
                  checked={settings.enableOrderAlerts}
                  onChange={e => setSettings(prev => ({ ...prev, enableOrderAlerts: e.target.checked }))}
                />
                <span className="text-sm text-slate-300">Exibir avisos visuais de pedidos em atraso</span>
              </label>
            </div>
          </div>

          <button 
            type="submit"
            className="bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm px-6 py-2.5 rounded-lg shadow-md transition cursor-pointer"
          >
            Guardar Configurações Gerais
          </button>
        </form>

        {/* Catálogo de Produtos */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex justify-between items-center border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">
                🛍️ Catálogo de Produtos
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Cadastre, edite ou remova produtos do menu de opções</p>
            </div>
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs px-4 py-2 rounded-lg transition cursor-pointer"
            >
              + Novo Produto
            </button>
          </div>

          {/* Tabela / Lista de Produtos */}
          <div className="space-y-3">
            {products.map(p => (
              <div 
                key={p.id} 
                className="flex items-center justify-between p-3 bg-slate-800/60 border border-slate-700/50 rounded-lg"
              >
                <div className="flex items-center gap-3">
                  {p.image_url ? (
                    <img 
                      src={p.image_url} 
                      alt={p.name} 
                      className="w-12 h-12 object-cover rounded-md border border-slate-700" 
                    />
                  ) : (
                    <div className="w-12 h-12 bg-slate-700 rounded-md flex items-center justify-center text-slate-400 text-xs">
                      Sem Foto
                    </div>
                  )}
                  <div>
                    <h3 className="text-sm font-semibold text-slate-200">{p.name}</h3>
                    <p className="text-xs text-slate-400">
                      R$ {Number(p.price || 0).toFixed(2)} • {p.cascas || 1} {Number(p.cascas) === 1 ? 'Casca' : 'Cascas'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenEditModal(p)}
                    className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-medium rounded transition cursor-pointer"
                  >
                    ✏️ Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProduct(p.id, p.name)}
                    className="px-3 py-1.5 bg-red-950/60 hover:bg-red-900 border border-red-800/50 text-red-300 text-xs font-medium rounded transition cursor-pointer"
                  >
                    🗑️ Excluir
                  </button>
                </div>
              </div>
            ))}

            {products.length === 0 && (
              <p className="text-xs text-slate-500 text-center py-4">Nenhum produto cadastrado no momento.</p>
            )}
          </div>
        </div>

      </div>

      {/* Modal de Criar / Editar Produto */}
      {isProductModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 w-full max-w-md space-y-4 shadow-xl">
            
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-200">
                {editingProduct ? '✏️ Editar Produto' : '🛍️ Novo Produto'}
              </h3>
              <button 
                type="button"
                onClick={() => setIsProductModalOpen(false)}
                className="text-slate-400 hover:text-slate-200 text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Nome do Produto</label>
                <input 
                  required
                  type="text" 
                  value={prodName}
                  onChange={e => setProdName(e.target.value)}
                  placeholder="Ex: Ovo Kinder Bueno"
                  className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Preço (R$)</label>
                  <input 
                    required
                    type="number" 
                    step="0.01"
                    value={prodPrice}
                    onChange={e => setProdPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Qtd. de Cascas</label>
                  <select
                    value={prodCascas}
                    onChange={e => setProdCascas(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="1">1 Casca</option>
                    <option value="2">2 Cascas</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Descrição</label>
                <textarea 
                  rows="2"
                  value={prodDescription}
                  onChange={e => setProdDescription(e.target.value)}
                  placeholder="Ingredientes ou observações..."
                  className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Foto do Produto {editingProduct && '(Opcional se não for alterar)'}
                </label>
                <input 
                  type="file" 
                  accept="image/png, image/jpeg, image/jpg"
                  onChange={e => setProdImage(e.target.files[0] || null)}
                  className="w-full text-xs text-slate-400 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:bg-slate-800 file:text-slate-200 hover:file:bg-slate-700"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium rounded transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingProd}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium rounded transition cursor-pointer"
                >
                  {isSubmittingProd ? 'Salvando...' : 'Salvar Produto'}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

    </div>
  );
}
