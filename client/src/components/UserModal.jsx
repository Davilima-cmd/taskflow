import React, { useState, useEffect } from 'react';

export default function UserModal({ isOpen, onClose, onSave, initialData }) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'VENDEDOR',
    limitDate: '2999-12-31'
  });

  // Preenche ou limpa o formulário quando o modal abre (com checagens de segurança)
  useEffect(() => {
    if (initialData) {
      // Trata com segurança a data para não quebrar a aplicação caso venha nula ou sem formato string
      let formattedDate = '2999-12-31';
      if (initialData.limit_date) {
        formattedDate = String(initialData.limit_date).split('T')[0];
      } else if (initialData.limitDate) {
        formattedDate = String(initialData.limitDate).split('T')[0];
      }

      setFormData({
        name: initialData.name || '',
        email: initialData.email || '',
        password: '',
        confirmPassword: '',
        role: initialData.role || (initialData.is_admin ? 'ADMIN' : 'VENDEDOR'),
        limitDate: formattedDate
      });
    } else {
      setFormData({
        name: '',
        email: '',
        password: '',
        confirmPassword: '',
        role: 'VENDEDOR',
        limitDate: '2999-12-31'
      });
    }
  }, [initialData, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();

    // Validação de senhas
    if (formData.password || formData.confirmPassword) {
      if (formData.password !== formData.confirmPassword) {
        alert("As senhas não conferem!");
        return;
      }
    }

    // Prepara os dados enviando os campos compatíveis tanto com 'is_admin' quanto 'role'
    const payload = {
      ...formData,
      is_admin: formData.role === 'ADMIN',
      limit_date: formData.limitDate || '2999-12-31'
    };

    onSave(payload);
  };

  const isEditing = Boolean(initialData);

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-4xl shadow-2xl overflow-hidden text-slate-100">
        
        {/* Header do Modal */}
        <div className="bg-indigo-600 px-6 py-4 flex justify-between items-center">
          <h2 className="text-lg font-semibold tracking-wide">
            {isEditing ? 'Editar Usuário / Redefinir Senha' : 'Cadastro de Usuário'}
          </h2>
          <button type="button" onClick={onClose} className="text-white/80 hover:text-white text-xl font-bold">&times;</button>
        </div>

        {/* Formulário */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1 text-slate-400">Login (E-mail) *</label>
              <input 
                type="email" 
                required
                className="w-full bg-slate-800 border border-slate-700 rounded p-2.5 focus:outline-none focus:border-indigo-500 text-sm text-slate-100"
                value={formData.email}
                onChange={e => setFormData({...formData, email: e.target.value})}
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1 text-slate-400">Nome Completo *</label>
              <input 
                type="text" 
                required
                className="w-full bg-slate-800 border border-slate-700 rounded p-2.5 focus:outline-none focus:border-indigo-500 text-sm text-slate-100"
                value={formData.name}
                onChange={e => setFormData({...formData, name: e.target.value})}
              />
            </div>
          </div>

          {/* Seleção de Perfil de Acesso */}
          <div className="bg-slate-800/50 p-4 rounded-lg border border-slate-800">
            <label className="block text-sm font-medium mb-1.5 text-slate-300">Perfil de Acesso / Permissões *</label>
            <select
              value={formData.role}
              onChange={e => setFormData({...formData, role: e.target.value})}
              className="w-full bg-slate-800 border border-slate-700 rounded p-2.5 text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
            >
              <option value="VENDEDOR">Vendedor (Visualiza apenas suas vendas | Sem acesso ao financeiro)</option>
              <option value="FINANCEIRO">Financeiro (Acesso a relatórios, faturamento e caixa)</option>
              <option value="ADMIN">Administrador (Acesso total ao sistema e usuários)</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1 text-slate-400">
                {isEditing ? 'Nova Senha (deixe em branco para manter)' : 'Senha *'}
              </label>
              <input 
                type="password" 
                required={!isEditing}
                className="w-full bg-slate-800 border border-slate-700 rounded p-2.5 focus:outline-none focus:border-indigo-500 text-sm text-slate-100"
                value={formData.password}
                placeholder={isEditing ? '••••••••' : 'Digite a senha'}
                onChange={e => setFormData({...formData, password: e.target.value})}
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1 text-slate-400">
                {isEditing ? 'Confirmar Nova Senha' : 'Confirmação de Senha *'}
              </label>
              <input 
                type="password" 
                required={!isEditing && Boolean(formData.password)}
                className="w-full bg-slate-800 border border-slate-700 rounded p-2.5 focus:outline-none focus:border-indigo-500 text-sm text-slate-100"
                value={formData.confirmPassword}
                placeholder={isEditing ? '••••••••' : 'Confirme a senha'}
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
