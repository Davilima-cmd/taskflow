import React, { useState } from 'react';

export default function UserModal({ isOpen, onClose, onSave }) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    isAdmin: false,
    limitDate: ''
  });

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (formData.password !== formData.confirmPassword) {
      alert("As senhas não conferem!");
      return;
    }
    onSave(formData);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-4xl shadow-2xl overflow-hidden text-slate-100">
        
        {/* Header do Modal */}
        <div className="bg-indigo-600 px-6 py-4 flex justify-between items-center">
          <h2 className="text-lg font-semibold tracking-wide">Cadastro de Usuário</h2>
          <button onClick={onClose} className="text-white/80 hover:text-white text-xl font-bold">&times;</button>
        </div>

        {/* Formulário */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1 text-slate-400">Login (E-mail) *</label>
              <input 
                type="email" 
                required
                className="w-full bg-slate-800 border border-slate-700 rounded p-2.5 focus:outline-none focus:border-indigo-500 text-sm"
                value={formData.email}
                onChange={e => setFormData({...formData, email: e.target.value})}
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1 text-slate-400">Nome Completo *</label>
              <input 
                type="text" 
                required
                className="w-full bg-slate-800 border border-slate-700 rounded p-2.5 focus:outline-none focus:border-indigo-500 text-sm"
                value={formData.name}
                onChange={e => setFormData({...formData, name: e.target.value})}
              />
            </div>
          </div>

          <div className="flex items-center space-x-3 bg-slate-800/50 p-3 rounded border border-slate-800">
            <input 
              type="checkbox" 
              id="adminCheckbox"
              className="w-4 h-4 text-indigo-600 bg-slate-800 border-slate-700 rounded focus:ring-indigo-500"
              checked={formData.isAdmin}
              onChange={e => setFormData({...formData, isAdmin: e.target.checked})}
            />
            <label htmlFor="adminCheckbox" className="text-sm font-medium text-slate-300 select-none cursor-pointer">
              Definir este usuário como Administrador
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1 text-slate-400">Senha *</label>
              <input 
                type="password" 
                required
                className="w-full bg-slate-800 border border-slate-700 rounded p-2.5 focus:outline-none focus:border-indigo-500 text-sm"
                value={formData.password}
                onChange={e => setFormData({...formData, password: e.target.value})}
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1 text-slate-400">Confirmação de Senha *</label>
              <input 
                type="password" 
                required
                className="w-full bg-slate-800 border border-slate-700 rounded p-2.5 focus:outline-none focus:border-indigo-500 text-sm"
                value={formData.confirmPassword}
                onChange={e => setFormData({...formData, confirmPassword: e.target.value})}
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1 text-slate-400">Data limite de acesso *</label>
              <input 
                type="date" 
                required
                className="w-full bg-slate-800 border border-slate-700 rounded p-2.5 focus:outline-none focus:border-indigo-500 text-sm text-slate-200"
                value={formData.limitDate}
                onChange={e => setFormData({...formData, limitDate: e.target.value})}
              />
            </div>
          </div>

          {/* Rodapé / Ações */}
          <div className="flex justify-end space-x-3 pt-4 border-t border-slate-800">
            <button 
              type="button" 
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 rounded transition"
            >
              Cancelar (Esc)
            </button>
            <button 
              type="submit"
              className="px-5 py-2 text-sm font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded transition shadow-md"
            >
              ✓ Confirmar
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}
