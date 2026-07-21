import React, { useState } from 'react';

export default function Settings() {
  const [settings, setSettings] = useState({
    storeName: "RED'ELICIAS",
    autoRefreshInterval: '30',
    enableSoundNotifications: true,
    enableOrderAlerts: true,
    defaultKanbanColumn: 'Pendente'
  });

  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    // Salva no localStorage para persistir as preferências locais do navegador
    localStorage.setItem('taskflow_settings', JSON.stringify(settings));
    
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  return (
    <div className="p-6 bg-slate-950 min-h-screen text-slate-100 font-sans">
      
      {/* Cabeçalho */}
      <div className="border-b border-slate-800 pb-4 mb-6">
        <h1 className="text-xl font-bold text-indigo-400">CONFIGURAÇÕES DO SISTEMA</h1>
        <p className="text-xs text-slate-500">Gerencie as preferências gerais e comportamento do TaskFlow</p>
      </div>

      {/* Alerta de Sucesso */}
      {savedSuccess && (
        <div className="mb-6 p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm rounded-lg flex items-center gap-2">
          <span>✓</span> Configurações salvas com sucesso!
        </div>
      )}

      {/* Formulário de Configurações */}
      <form onSubmit={handleSubmit} className="max-w-2xl space-y-6">
        
        {/* Seção 1: Dados da Loja */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider border-b border-slate-800 pb-2">
            🏬 Identificação da Unidade
          </h2>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Nome do Estabelecimento / Loja</label>
            <input 
              type="text" 
              className="w-full bg-slate-800 border border-slate-700 rounded p-2.5 text-sm focus:outline-none focus:border-indigo-500 text-slate-200"
              value={settings.storeName}
              onChange={e => setSettings({...settings, storeName: e.target.value})}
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
              <label className="block text-xs font-medium text-slate-400 mb-1">Coluna inicial de novos pedidos</label>
              <select 
                className="w-full bg-slate-800 border border-slate-700 rounded p-2.5 text-sm focus:outline-none focus:border-indigo-500 text-slate-200"
                value={settings.defaultKanbanColumn}
                onChange={e => setSettings({...settings, defaultKanbanColumn: e.target.value})}
              >
                <option value="Pendente">Pendente</option>
                <option value="Em Produção">Em Produção</option>
                <option value="Aguardando">Aguardando</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Atualização automática do Quadro</label>
              <select 
                className="w-full bg-slate-800 border border-slate-700 rounded p-2.5 text-sm focus:outline-none focus:border-indigo-500 text-slate-200"
                value={settings.autoRefreshInterval}
                onChange={e => setSettings({...settings, autoRefreshInterval: e.target.value})}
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
                onChange={e => setSettings({...settings, enableSoundNotifications: e.target.checked})}
              />
              <span className="text-sm text-slate-300">Tocar alerta sonoro ao receber novos pedidos</span>
            </label>

            <label className="flex items-center gap-3 cursor-pointer">
              <input 
                type="checkbox" 
                className="w-4 h-4 text-indigo-600 bg-slate-800 border-slate-700 rounded focus:ring-indigo-500"
                checked={settings.enableOrderAlerts}
                onChange={e => setSettings({...settings, enableOrderAlerts: e.target.checked})}
              />
              <span className="text-sm text-slate-300">Exibir avisos visuais de pedidos em atraso</span>
            </label>
          </div>
        </div>

        {/* Botão de Ação */}
        <div className="pt-2">
          <button 
            type="submit"
            className="bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm px-6 py-2.5 rounded-lg shadow-md transition"
          >
            Guardar Configurações
          </button>
        </div>

      </form>
    </div>
  );
}
