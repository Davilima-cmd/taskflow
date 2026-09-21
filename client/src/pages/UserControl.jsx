import React, { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../services/api';
import UserModal from '../components/UserModal';

// Helper para extrair as iniciais do nome
const initials = (name = '') => {
  if (!name) return '';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
};

// Formata a data limite para o padrão brasileiro (DD/MM/AAAA)
const formatDateLimit = (limitDate) => {
  if (!limitDate) return '31/12/2999';
  try {
    const dateStr = String(limitDate).split('T')[0];
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return '31/12/2999';
  } catch {
    return '31/12/2999';
  }
};

// Formata a data e hora do registro
const formatDateTime = (dateVal) => {
  if (!dateVal) return '-';
  try {
    const d = new Date(dateVal);
    return isNaN(d.getTime()) ? '-' : d.toLocaleString('pt-BR');
  } catch {
    return '-';
  }
};

export default function UserControl() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  // Busca os usuários do banco usando a instância do Axios
  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/users');
      const data = Array.isArray(res.data) 
        ? res.data 
        : (res.data.users || res.data.data || []);

      setUsers(data);
    } catch (err) {
      console.error('❌ Erro ao buscar usuários:', err);
      setUsers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleOpenCreateModal = () => {
    setEditingUser(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (user) => {
    setEditingUser(user);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingUser(null);
  };

  const handleSaveUser = async (userData) => {
    try {
      if (editingUser) {
        await api.put(`/users/${editingUser.id}`, userData);
      } else {
        await api.post('/users', userData);
      }
      handleCloseModal();
      fetchUsers();
    } catch (err) {
      alert(err.response?.data?.error || err.response?.data?.message || 'Erro ao salvar usuário no servidor.');
    }
  };

  const handleDeleteUser = async (id, name) => {
    if (!window.confirm(`Tem certeza que deseja excluir permanentemente o usuário "${name}"?`)) {
      return;
    }
    try {
      await api.delete(`/users/${id}`);
      fetchUsers();
    } catch (err) {
      alert(err.response?.data?.error || err.response?.data?.message || 'Erro ao excluir usuário.');
    }
  };

  const toggleSuspended = async (id) => {
    try {
      await api.patch(`/users/${id}/toggle-status`);
      fetchUsers();
    } catch (err) {
      alert('Erro ao alterar status de suspensão do usuário.');
    }
  };

  // Filtragem memoizada por nome e e-mail
  const filteredUsers = useMemo(() => {
    const search = searchTerm.toLowerCase().trim();
    if (!search) return users;

    return users.filter((user) => {
      if (!user) return false;
      const name = user.name ? String(user.name).toLowerCase() : '';
      const email = user.email ? String(user.email).toLowerCase() : '';

      return name.includes(search) || email.includes(search);
    });
  }, [users, searchTerm]);

  return (
    <div style={{ padding: '8px 4px', color: 'var(--ink)' }}>
      {/* Cabeçalho da Página */}
      <div className="page-header">
        <div>
          <h1 className="page-title">👥 Controle de Usuários</h1>
          <p className="page-subtitle">Gerencie permissões, perfis de acesso e contas do sistema Red'elicias</p>
        </div>

        <button 
          type="button"
          onClick={handleOpenCreateModal}
          className="btn"
        >
          <span style={{ fontSize: '18px', lineHeight: 1 }}>+</span> Adicionar usuário
        </button>
      </div>

      {/* Barra de Pesquisa */}
      <div style={{ marginBottom: '20px', maxWidth: '420px' }} className="field">
        <input 
          type="text" 
          placeholder="Pesquise por nome ou e-mail..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {/* Tabela Principal em Liquid Glass */}
      <div className="card" style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '780px' }}>
          <thead>
            <tr style={{ 
              borderBottom: '1px solid var(--glass-border)', 
              background: 'var(--k-panel-low)',
              color: 'var(--ink-soft)',
              fontSize: '11px',
              textTransform: 'uppercase',
              letterSpacing: '0.05em'
            }}>
              <th style={{ padding: '16px' }}>Usuário</th>
              <th style={{ padding: '16px' }}>Perfil de Acesso</th>
              <th style={{ padding: '16px' }}>Desativado</th>
              <th style={{ padding: '16px' }}>Data Limite</th>
              <th style={{ padding: '16px' }}>Últ. Atualização</th>
              <th style={{ padding: '16px', textAlign: 'center' }}>Ações</th>
            </tr>
          </thead>
          <tbody style={{ fontSize: '13.5px' }}>
            {loading ? (
              <tr>
                <td colSpan="6" style={{ padding: '32px', textAlign: 'center', color: 'var(--ink-soft)' }}>
                  Carregando usuários do banco...
                </td>
              </tr>
            ) : filteredUsers.length === 0 ? (
              <tr>
                <td colSpan="6" style={{ padding: '32px', textAlign: 'center', color: 'var(--ink-soft)' }}>
                  Nenhum usuário encontrado.
                </td>
              </tr>
            ) : (
              filteredUsers.map((user) => {
                const userRole = user.role || (user.is_admin ? 'ADMIN' : 'VENDEDOR');
                return (
                  <tr key={user.id} style={{ 
                    borderBottom: '1px solid var(--k-panel-low)',
                    transition: 'background 0.2s ease'
                  }}>
                    {/* Usuário + Avatar */}
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div className="avatar" style={{ background: user.color || 'var(--accent)' }}>
                          {initials(user.name)}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, color: 'var(--ink)' }}>{user.name}</div>
                          <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>{user.email}</div>
                        </div>
                      </div>
                    </td>

                    {/* Badge do Perfil */}
                    <td style={{ padding: '14px 16px' }}>
                      <span style={{
                        padding: '4px 10px',
                        borderRadius: '8px',
                        fontSize: '11px',
                        fontWeight: 700,
                        letterSpacing: '0.04em',
                        display: 'inline-block',
                        background: userRole === 'ADMIN' ? 'rgba(244, 63, 94, 0.18)' : userRole === 'FINANCEIRO' ? 'rgba(16, 185, 129, 0.18)' : 'rgba(59, 130, 246, 0.18)',
                        color: userRole === 'ADMIN' ? '#f43f5e' : userRole === 'FINANCEIRO' ? '#34d399' : '#60a5fa',
                        border: `1px solid ${userRole === 'ADMIN' ? 'rgba(244, 63, 94, 0.35)' : userRole === 'FINANCEIRO' ? 'var(--k-success-soft)' : 'var(--k-accent-soft)'}`
                      }}>
                        {userRole}
                      </span>
                    </td>

                    {/* Status Desativado / Suspenso */}
                    <td style={{ padding: '14px 16px' }}>
                      <button 
                        type="button"
                        onClick={() => toggleSuspended(user.id)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '8px',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          background: user.is_suspended ? 'var(--k-danger-soft)' : 'var(--k-success-soft)',
                          color: user.is_suspended ? 'var(--k-danger-soft-ink)' : 'var(--k-success-soft-ink)',
                          border: `1px solid ${user.is_suspended ? 'var(--k-danger-soft)' : 'var(--k-success-soft)'}`,
                          transition: 'all 0.2s ease'
                        }}
                      >
                        {user.is_suspended ? 'Sim' : 'Não'}
                      </button>
                    </td>

                    {/* Data Limite */}
                    <td style={{ padding: '14px 16px', color: 'var(--ink-soft)', fontFamily: 'monospace', fontSize: '12px' }}>
                      {formatDateLimit(user.limit_date)}
                    </td>

                    {/* Última Atualização */}
                    <td style={{ padding: '14px 16px', color: 'var(--ink-muted)', fontFamily: 'monospace', fontSize: '12px' }}>
                      {formatDateTime(user.updated_at || user.created_at)}
                    </td>

                    {/* Ações */}
                    <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                        <button 
                          type="button"
                          onClick={() => handleOpenEditModal(user)}
                          className="btn-ghost"
                          style={{ padding: '5px 10px', fontSize: '12px' }}
                        >
                          ✏️ Editar
                        </button>
                        <button 
                          type="button"
                          onClick={() => handleDeleteUser(user.id, user.name)}
                          style={{
                            padding: '5px 10px',
                            fontSize: '12px',
                            borderRadius: 'var(--radius)',
                            border: '1px solid var(--k-danger-soft)',
                            background: 'var(--k-danger-soft)',
                            color: 'var(--k-danger-soft-ink)',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease'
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

      {/* Modal de Criação e Edição */}
      <UserModal 
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        onSave={handleSaveUser}
        initialData={editingUser}
      />
    </div>
  );
}
