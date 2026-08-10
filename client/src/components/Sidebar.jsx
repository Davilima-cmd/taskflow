// Red'elicias Sidebar Component - Apple Slim & macOS Dark Glass
import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

// Ícones SVG minimalistas estilo Apple (Lucide / Feather)
const Icons = {
  Board: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
      <line x1="9" y1="3" x2="9" y2="21" />
    </svg>
  ),
  Tasks: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </svg>
  ),
  Users: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
  Finance: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="1" x2="12" y2="23" />
      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    </svg>
  ),
  Products: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2L2 7l10 5 10-5-10-5z" />
      <path d="M2 17l10 5 10-5" />
      <path d="M2 12l10 5 10-5" />
    </svg>
  ),
  Stock: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
      <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
      <line x1="12" y1="22.08" x2="12" y2="12" />
    </svg>
  ),
  Ingredients: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 2v7.31M14 2v7.31M8.5 2h7M14 9.3a6.5 6.5 0 1 1-4 0" />
    </svg>
  ),
  Docs: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <polyline points="10 9 9 9 8 9" />
    </svg>
  ),
  Chat: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  ),
  ChevronLeft: () => (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  ),
  ChevronRight: () => (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  )
};

const initials = (name = '') =>
  name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

export default function Sidebar() {
  const { user, logout } = useAuth();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [imgError, setImgError] = useState(false);

  const isAdmin = user?.is_admin || user?.role === 'ADMIN' || user?.role === 'admin';

  return (
    <aside 
      className={`sidebar ${isCollapsed ? 'collapsed' : ''}`}
      style={{
        width: isCollapsed ? '68px' : '230px',
        transition: 'width 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between'
      }}
    >
      {/* Botão para Expandir / Recolher Slim */}
      <button
        onClick={() => setIsCollapsed(!isCollapsed)}
        title={isCollapsed ? "Expandir menu" : "Recolher menu"}
        style={{
          position: 'absolute',
          right: '-11px',
          top: '22px',
          background: 'rgba(40, 40, 45, 0.9)',
          color: '#86868b',
          border: '1px solid rgba(255, 255, 255, 0.15)',
          borderRadius: '50%',
          width: '22px',
          height: '22px',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10,
          backdropFilter: 'blur(10px)',
          transition: 'all 0.2s ease'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.color = '#ffffff';
          e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.3)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.color = '#86868b';
          e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.15)';
        }}
      >
        {isCollapsed ? <Icons.ChevronRight /> : <Icons.ChevronLeft />}
      </button>

      <div>
        {/* Marca / Logo Red'elicias Slim */}
        <div 
          className="sidebar-brand" 
          style={{ 
            padding: '14px 8px 20px', 
            overflow: 'hidden', 
            whiteSpace: 'nowrap',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}
        >
          {!imgError ? (
            <img 
              src="/image_fc32cc.jpg" 
              alt="Red'elicias" 
              className="sidebar-logo"
              onError={() => setImgError(true)}
            />
          ) : (
            <div style={{
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              background: 'rgba(255, 45, 85, 0.15)',
              border: '1px solid rgba(255, 45, 85, 0.3)',
              color: 'var(--accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: '700',
              fontSize: '12px',
              flexShrink: 0
            }}>
              R
            </div>
          )}

          {!isCollapsed && (
            <span style={{ 
              fontWeight: '600', 
              fontSize: '15px', 
              color: '#f5f5f7',
              letterSpacing: '-0.02em'
            }}>
              Red'elicias
            </span>
          )}
        </div>

        {/* Navegação Slim */}
        <nav className="sidebar-nav">
          <NavLink 
            to="/" 
            end 
            className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
            title={isCollapsed ? "Quadro" : ""}
          >
            <Icons.Board />
            {!isCollapsed && <span>Quadro</span>}
          </NavLink>

          <NavLink 
            to="/tasks" 
            className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
            title={isCollapsed ? "Tarefas" : ""}
          >
            <Icons.Tasks />
            {!isCollapsed && <span>Tarefas</span>}
          </NavLink>

          <NavLink 
            to="/users" 
            className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
            title={isCollapsed ? "Usuários" : ""}
          >
            <Icons.Users />
            {!isCollapsed && <span>Usuários</span>}
          </NavLink>

          {/* Módulo Financeiro */}
          {isAdmin && (
            <NavLink 
              to="/finance" 
              className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
              title={isCollapsed ? "Financeiro" : ""}
            >
              <Icons.Finance />
              {!isCollapsed && <span>Financeiro</span>}
            </NavLink>
          )}

          <NavLink 
            to="/products" 
            className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
            title={isCollapsed ? "Produtos" : ""}
          >
            <Icons.Products />
            {!isCollapsed && <span>Produtos</span>}
          </NavLink>

          <NavLink 
            to="/stock" 
            className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
            title={isCollapsed ? "Estoque" : ""}
          >
            <Icons.Stock />
            {!isCollapsed && <span>Estoque</span>}
          </NavLink>

          <NavLink 
            to="/ingredients" 
            className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
            title={isCollapsed ? "Insumos" : ""}
          >
            <Icons.Ingredients />
            {!isCollapsed && <span>Insumos</span>}
          </NavLink>

          <NavLink 
            to="/docs" 
            className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
            title={isCollapsed ? "Docs" : ""}
          >
            <Icons.Docs />
            {!isCollapsed && <span>Docs</span>}
          </NavLink>

          <NavLink 
            to="/chat" 
            className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
            title={isCollapsed ? "Chat" : ""}
          >
            <Icons.Chat />
            {!isCollapsed && <span>Chat</span>}
          </NavLink>
        </nav>
      </div>

      {/* Rodapé / Usuário Apple Minimalist */}
      <div className="sidebar-footer" style={{ overflow: 'hidden' }}>
        <div className="avatar" style={{ background: user?.color || 'var(--accent)' }}>
          {initials(user?.name)}
        </div>
        
        {!isCollapsed && (
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, marginLeft: '6px' }}>
            <span className="sidebar-user-name" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user?.name}
            </span>
            <span style={{ fontSize: '10px', color: 'var(--ink-soft)', fontWeight: '400' }}>
              {isAdmin ? 'Administrador' : 'Membro'}
            </span>
          </div>
        )}

        {!isCollapsed && (
          <button className="sidebar-logout" onClick={logout} title="Sair">
            Sair
          </button>
        )}
      </div>
    </aside>
  );
}
