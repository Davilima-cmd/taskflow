import React, { useState } from 'react';
import UserModal from '../components/UserModal';

export default function UserControl() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [users, setUsers] = useState([
    // Mock inicial simulando os dados reais vindos do banco
    { id: 1, name: 'ANDRÉ PRODUÇÃO', email: 'andre@producao.com', isAdmin: true, isSuspended: true, limitDate: '2026-07-14', updatedAt: '18/12/2025 23:38' },
    { id: 2, name: 'NAMBIO FERREIRA', email: 'nambio.ferreira@producao.com', isAdmin: true, isSuspended: false, limitDate: '2999-12-31', updatedAt: '28/04/2026 10:47' }
  ]);

  const handleSaveUser = (newUserData) => {
    const newUser = {
      id: Date.now(),
      name: newUserData.name.toUpperCase(),
      email: newUserData.email,
      isAdmin: newUserData.isAdmin,
      isSuspended: false,
      limitDate: newUserData.limitDate,
      updatedAt: new Date().toLocaleString('pt-BR', { hour12: false }).substring(0, 16)
    };
    setUsers([...users, newUser]);
  };

  const toggleSuspended = (id) => {
    setUsers(users.map(u => u.id === id ? { ...u, isSuspended: !u.isSuspended } : u));
  };

  const filteredUsers = users.filter(user => 
    user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="p-6 bg-slate-950 min-h-screen text-slate-100 font-sans">
      
      {/* Abas Superiores Modulares */}
      <div className="flex space-x-6 border-b border-slate-800 mb-6 text-xs font-semibold tracking-wider text-slate-400">
        <button className="pb-3 border-b-2 border-indigo-500 text-indigo-400">USUÁRIOS</button>
        <button className="pb-3 hover:text-slate-200 transition">CONFIGURAÇÕES</button>
      </div>

      {/* Ferramentas de Controle */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <button 
          onClick={() => setIsModalOpen(true)}
          className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-sm px-4 py-2.5 rounded shadow flex items-center gap-1.5 transition self-start"
        >
          <span className="text-lg font-bold leading-none">+</span> Adicionar usuário
        </button>

        <div className="relative w-full sm:max-w-md">
          <input 
            type="text" 
            placeholder="Pesquise pelo nome ou email do usuário..."
            className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-sm focus:outline-none focus:border-indigo-500 placeholder-slate-500"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {/* Tabela Principal Grid */}
      <div className="bg-slate-900 border border-slate-800 rounded-lg overflow-x-auto shadow-xl">
        <table className="w-full text-left border-collapse min-w-[800px]">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-900/50 text-slate-400 text-xs font-semibold tracking-wider uppercase">
              <th className="py-3.5 px-4">Nome/Usuário</th>
              <th className="py-3.5 px-4">Admin</th>
              <th className="py-3.5 px-4">Desativado</th>
              <th className="py-3.5 px-4">Data limite de acesso</th>
              <th className="py-3.5 px-4">Últ. atualização</th>
              <th className="py-3.5 px-4 text-center">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-sm">
            {filteredUsers.map(user => (
              <tr key={user.id} className="hover:bg-slate-800/30 transition">
                <td className="py-3.5 px-4">
                  <div className="font-medium text-slate-200">{user.name}</div>
                  <div className="text-xs text-slate-500">{user.email}</div>
                </td>
                <td className="py-3.5 px-4">
                  <span className={`px-2 py-0.5 rounded text-xs font-semibold ${user.isAdmin ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' : 'bg-slate-800 text-slate-500'}`}>
                    {user.isAdmin ? 'Sim' : 'Não'}
                  </span>
                </td>
                <td className="py-3.5 px-4">
                  <button 
                    onClick={() => toggleSuspended(user.id)}
                    className={`px-2 py-0.5 rounded text-xs font-semibold border transition ${user.isSuspended ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'}`}
                  >
                    {user.isSuspended ? 'Sim' : 'Não'}
                  </button>
                </td>
                <td className="py-3.5 px-4 text-slate-300 font-mono text-xs">
                  {user.limitDate.split('-').reverse().join('/')}
                </td>
                <td className="py-3.5 px-4 text-slate-400 font-mono text-xs">
                  {user.updatedAt}
                </td>
                <td className="py-3.5 px-4 text-center">
                  <button className="text-slate-500 hover:text-indigo-400 p-1 text-lg font-bold transition">⋮</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Injeção Dinâmica do Modal */}
      <UserModal 
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveUser}
      />
    </div>
  );
}
