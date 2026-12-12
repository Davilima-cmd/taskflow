import React, { useState, useEffect } from 'react';

export default function UserModal({ isOpen, onClose, onSave, initialData }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('VENDEDOR');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [limitDate, setLimitDate] = useState('2999-12-31');
  const [loading, setLoading] = useState(false);

  // Fecha o modal ao pressionar a tecla ESC
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Inicializa ou limpa os campos com base nos dados recebidos
  useEffect(() => {
    if (initialData) {
      setName(initialData.name || '');
      setEmail(initialData.email || '');
      setRole(initialData.role || (initialData.is_admin ? 'ADMIN' : 'VENDEDOR'));
      
      if (initialData.limit_date) {
        setLimitDate(String(initialData.limit_date).split('T')[0]);
      } else {
        setLimitDate('2999-12-31');
      }
    } else {
      setName('');
      setEmail('');
      setRole('VENDEDOR');
      setLimitDate('2999-12-31');
    }
    setPassword('');
    setConfirmPassword('');
  }, [initialData, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (password && password !== confirmPassword) {
      alert('As senhas não coincidem!');
      return;
    }

    const payload = {
      name,
      email,
      role,
      limit_date: limitDate
    };

    if (password) {
      payload.password = password;
    }

    setLoading(true);
    try {
      await onSave(payload);
    } catch (err) {
      console.error('Erro ao salvar usuário:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div 
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px'
      }}
      onClick={onClose}
    >
      <div 
        className="card" 
        style={{
          width: '100%',
          maxWidth: '480px',
          padding: '28px',
          borderRadius: '16px',
          boxShadow: '0 20px 50px rgba(0,0,0,0.6)',
          background: 'var(--surface, #16161a)',
          border: '1px solid var(--glass-border, var(--k-panel-high))',
          position: 'relative'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Botão Fechar */}
        <button 
          onClick={onClose}
          type="button"
          aria-label="Fechar modal"
          style={{
            position: 'absolute',
            top: '20px',
            right: '20px',
            background: 'transparent',
            border: 'none',
            color: 'var(--ink-soft, #888)',
            fontSize: '20px',
            cursor: 'pointer',
            lineHeight: 1
          }}
        >
          ✕
        </button>

        {/* Cabeçalho do Modal */}
        <div style={{ marginBottom: '24px' }}>
          <h2 style={{ fontSize: '20px', fontWeight: 700, color: 'var(--ink, #fff)' }}>
            {initialData ? '✏️ Editar Usuário' : '👤 Novo Usuário'}
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--ink-soft, #888)', marginTop: '4px' }}>
            {initialData ? 'Altere as informações ou redefina a senha.' : 'Preencha os dados para criar o usuário.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          {/* Nome */}
          <div className="field">
            <label style={{ display: 'block', marginBottom: '6px', fontSize: '12.5px', color: 'var(--ink-soft, #ccc)' }}>
              Nome Completo *
            </label>
            <input 
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Davi Lima"
              style={{ width: '100%' }}
            />
          </div>

          {/* Email */}
          <div className="field">
            <label style={{ display: 'block', marginBottom: '6px', fontSize: '12.5px', color: 'var(--ink-soft, #ccc)' }}>
              E-mail de Acesso *
            </label>
            <input 
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="davi@admin.com"
              style={{ width: '100%' }}
            />
          </div>

          {/* Perfil de Acesso */}
          <div className="field">
            <label style={{ display: 'block', marginBottom: '6px', fontSize: '12.5px', color: 'var(--ink-soft, #ccc)' }}>
              Perfil de Acesso *
            </label>
            <select 
              value={role} 
              onChange={(e) => setRole(e.target.value)}
              style={{ width: '100%' }}
            >
              <option value="ADMIN">Administrador (Acesso Total)</option>
              <option value="GERENTE">Gerente</option>
              <option value="VENDEDOR">Vendedor / Operador</option>
              <option value="COMPRADOR">Comprador</option>
              <option value="FINANCEIRO">Financeiro</option>
              <option value="ESTOQUISTA">Estoquista</option>
            </select>
          </div>

          {/* Senha */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div className="field">
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '12.5px', color: 'var(--ink-soft, #ccc)' }}>
                {initialData ? 'Nova Senha' : 'Senha *'}
              </label>
              <input 
                type="password"
                required={!initialData}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={initialData ? 'Deixe em branco' : '••••••••'}
                style={{ width: '100%' }}
              />
            </div>

            <div className="field">
              <label style={{ display: 'block', marginBottom: '6px', fontSize: '12.5px', color: 'var(--ink-soft, #ccc)' }}>
                Confirmar Senha
              </label>
              <input 
                type="password"
                required={!initialData || !!password}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                style={{ width: '100%' }}
              />
            </div>
          </div>

          {/* Data Limite de Acesso */}
          <div className="field">
            <label style={{ display: 'block', marginBottom: '6px', fontSize: '12.5px', color: 'var(--ink-soft, #ccc)' }}>
              Data Limite de Acesso
            </label>
            <input 
              type="date"
              value={limitDate}
              onChange={(e) => setLimitDate(e.target.value)}
              style={{ width: '100%' }}
            />
          </div>

          {/* Rodapé / Ações */}
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '12px' }}>
            <button 
              type="button" 
              className="btn-ghost" 
              onClick={onClose}
              disabled={loading}
              style={{ padding: '10px 18px', fontSize: '13px' }}
            >
              Cancelar
            </button>
            <button 
              type="submit" 
              className="btn" 
              disabled={loading}
              style={{ 
                padding: '10px 20px', 
                fontSize: '13px', 
                fontWeight: 600,
                opacity: loading ? 0.7 : 1,
                cursor: loading ? 'not-allowed' : 'pointer'
              }}
            >
              {loading ? 'Salvando...' : '✓ Confirmar'}
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}
