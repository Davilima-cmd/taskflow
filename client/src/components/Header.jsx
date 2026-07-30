import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export default function Header() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="top-header" style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '16px 24px',
      background: 'var(--bg-glass-header, rgba(18, 18, 20, 0.6))',
      backdropFilter: 'blur(12px)',
      borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
      position: 'sticky',
      top: 0,
      zIndex: 100
    }}>
      {/* Título da Seção / Boas-vindas */}
      <div>
        <h2 style={{ fontSize: '18px', fontWeight: '600', margin: 0 }}>
          Olá, {user?.name?.split(' ')[0]} 👋
        </h2>
        <span style={{ fontSize: '12px', opacity: 0.6 }}>
          {new Date().toLocaleDateString('pt-BR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
        </span>
      </div>

      {/* Controles do Lado Direito */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        {/* Botão Alternador de Tema */}
        <button
          onClick={toggleTheme}
          title="Alternar Tema"
          style={{
            background: 'rgba(255, 255, 255, 0.05)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '10px',
            padding: '8px 12px',
            color: 'inherit',
            cursor: 'pointer',
            fontSize: '14px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          {theme === 'dark' ? '🌙 Escuro' : '☀️ Claro'}
        </button>

        {/* Informações do Usuário */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              background: user?.color || '#e11d48',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 'bold',
              color: '#fff',
              fontSize: '14px'
            }}
          >
            {user?.name?.charAt(0).toUpperCase()}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '13px', fontWeight: '600' }}>{user?.name}</span>
            <span style={{ fontSize: '10px', opacity: 0.7, textTransform: 'uppercase' }}>
              {user?.role || (user?.is_admin ? 'ADMIN' : 'EQUIPE')}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
