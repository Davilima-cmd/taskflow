import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import PasswordInput from '../components/PasswordInput.jsx';

/**
 * Tela de acesso — layout Kinetic (frontend_html_reference · Image 15).
 * Marca âmbar, cartão branco com elevação Level 3, campos de 40px com foco
 * âmbar e botão primário pill.
 */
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
    <div className="auth-screen">
      <div className="auth-card">
        {/* Marca */}
        <div className="auth-mark">
          <span className="ms" style={{ fontSize: 26 }}>dataset</span>
        </div>

        <h1 className="auth-brand">Red&apos;elicias</h1>
        <p className="auth-sub">ERP Gerencial — acesse sua conta</p>

        {/* Erro */}
        {error && <div className="auth-error" role="alert">{error}</div>}

        {/* Formulário */}
        <form onSubmit={handleSubmit} style={{ textAlign: 'left' }}>
          <div className="field">
            <label htmlFor="email-input">E-mail</label>
            <input
              id="email-input"
              type="email"
              autoComplete="email"
              placeholder="seuemail@redelicias.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
            />
          </div>

          <div className="field">
            <label htmlFor="password-input">Senha</label>
            <PasswordInput
              id="password-input"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
            />
          </div>

          <button type="submit" className="k-btn primary block lg" disabled={loading}>
            {loading ? 'Entrando...' : 'Entrar no sistema'}
          </button>
        </form>

        <p className="t-body-sm t-muted" style={{ marginTop: 18, marginBottom: 0 }}>
          Acesso restrito à equipe operacional da unidade.
        </p>
      </div>
    </div>
  );
}