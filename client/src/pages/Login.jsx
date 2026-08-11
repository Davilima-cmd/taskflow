import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { login } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    setError('');
    setLoading(true);

    try {
      await login(email, password);
    } catch (err) {
      setError(err.message || 'Erro ao realizar login. Verifique suas credenciais.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      width: '100vw',
      background: '#0f0f12',
      padding: '20px'
    }}>
      <div className="card" style={{
        width: '100%',
        maxWidth: '400px',
        padding: '32px',
        borderRadius: '16px',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.4)'
      }}>
        {/* Cabeçalho */}
        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          <h1 style={{ 
            fontSize: '24px', 
            fontWeight: '700', 
            color: 'var(--ink, #fff)',
            marginBottom: '8px'
          }}>
            🍓 Red'elicias
          </h1>
          <p style={{ fontSize: '14px', color: 'var(--ink-soft, #888)' }}>
            ERP Gerencial — Acesse sua conta
          </p>
        </div>

        {/* Mensagem de Erro */}
        {error && (
          <div style={{
            padding: '10px 14px',
            borderRadius: '8px',
            background: 'rgba(239, 68, 68, 0.15)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#fca5a5',
            fontSize: '13px',
            marginBottom: '20px',
            textAlign: 'center'
          }}>
            {error}
          </div>
        )}

        {/* Formulário */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="field">
            <label 
              htmlFor="email-input"
              style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--ink-soft, #ccc)' }}
            >
              E-mail
            </label>
            <input 
              id="email-input"
              type="email" 
              autoComplete="email"
              placeholder="seuemail@redelicias.com" 
              value={email} 
              onChange={(e) => setEmail(e.target.value)} 
              required
              disabled={loading}
              style={{ width: '100%' }}
            />
          </div>

          <div className="field">
            <label 
              htmlFor="password-input"
              style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: 'var(--ink-soft, #ccc)' }}
            >
              Senha
            </label>
            <input 
              id="password-input"
              type="password" 
              autoComplete="current-password"
              placeholder="••••••••" 
              value={password} 
              onChange={(e) => setPassword(e.target.value)} 
              required 
              disabled={loading}
              style={{ width: '100%' }}
            />
          </div>

          <button 
            type="submit" 
            className="btn" 
            disabled={loading}
            style={{ 
              width: '100%', 
              marginTop: '10px',
              padding: '12px',
              fontSize: '14px',
              fontWeight: '600',
              justifyContent: 'center',
              opacity: loading ? 0.7 : 1,
              cursor: loading ? 'not-allowed' : 'pointer'
            }}
          >
            {loading ? 'Entrando...' : 'Entrar no Sistema'}
          </button>
        </form>
      </div>
    </div>
  );
}
