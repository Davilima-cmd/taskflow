import React, { useState, useEffect } from 'react';
import axios from 'axios';
import UserModal from '../components/UserModal';

export default function UserControl() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  // 1. Busca os usuários do banco ao carregar a página
  const fetchUsers = async () => {
    try {
      const res = await axios.get('/api/users');
      setUsers(res.data);
    } catch (err) {
      console.error('Erro ao buscar usuários:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  // 2. Envia o novo usuário cadastrado no modal para o servidor
  const handleSaveUser = async (newUserData) => {
    try {
      await axios.post('/api/users', newUserData);
      fetchUsers(); // Recarrega a tabela com os dados atualizados do banco
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao salvar usuário no servidor.');
    }
  };

  // 3. Alterna o status (Desativado / Ativo) direto no banco
  const toggleSuspended = async (id) => {
    try {
      await axios.patch(`/api/users/${id}/toggle-status`);
      fetchUsers(); // Recarrega para mostrar o status atualizado
    } catch (err) {
      alert('Erro ao alterar status do usuário.');
    }
  };

  const filteredUsers = users.filter(user => 
    (user.name && user.name.toLowerCase().includes(searchTerm.toLowerCase())) ||
    (user.email && user.email.toLowerCase().includes(searchTerm.toLowerCase()))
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
            {loading ? (
              <tr>
                <td colSpan="6" className="py-6 text-center text-slate-500">
                  A carregar usuários do banco...
                </td>
              </tr>
            ) : filteredUsers.length === 0 ? (
              <tr>
                <td colSpan="6" className="py-6 text-center text-slate-500">
                  Nenhum usuário encontrado.
                </td>
              </tr>
            ) : (
              filteredUsers.map(user => (
                <tr key={user.id} className="hover:bg-slate-800/30 transition">
                  <td className="py-3.5 px-4">
                    <div className="font-medium text-slate-200">{user.name}</div>
                    <div className="text-xs text-slate-500">{user.email}</div>
                  </td>
                  <td className="py-3.5 px-4">
                    <span className={`px-2 py-0.5 rounded text-xs font-semibold ${user.is_admin ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' : 'bg-slate-800 text-slate-500'}`}>
                      {user.is_admin ? 'Sim' : 'Não'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <button 
                      onClick={() => toggleSuspended(user.id)}
                      className={`px-2 py-0.5 rounded text-xs font-semibold border transition ${user.is_suspended ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'}`}
                    >
                      {user.is_suspended ? 'Sim' : 'Não'}
                    </button>
                  </td>
                  <td className="py-3.5 px-4 text-slate-300 font-mono text-xs">
                    {user.limit_date ? user.limit_date.split('-').reverse().join('/') : '31/12/2999'}
                  </td>
                  <td className="py-3.5 px-4 text-slate-400 font-mono text-xs">
                    {new Date(user.updated_at || user.created_at).toLocaleString('pt-BR')}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    <button className="text-slate-500 hover:text-indigo-400 p-1 text-lg font-bold transition">⋮</button>
                  </td>
                </tr>
              ))
            )}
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
