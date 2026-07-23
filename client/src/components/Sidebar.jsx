// Red'elicias Sidebar Component - Liquid Glass Style
import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const initials = (name = '') =>
  name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

export default function Sidebar({ onProductsClick }) {
  const { user, logout } = useAuth();
  const [isCollapsed, setIsCollapsed] = useState(false);

  return (
    <aside 
      className={`sidebar ${isCollapsed ? 'collapsed' : ''}`}
      style={{
        width: isCollapsed ? '70px' : '240px',
        transition: 'width 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between'
      }}
    >
      {/* Botão para Expandir / Recolher em Liquid Glass */}
      <button
        onClick={() => setIsCollapsed(!isCollapsed)}
        title={isCollapsed ? "Expandir menu" : "Recolher menu"}
        style={{
          position: 'absolute',
          right: '-12px',
          top: '20px',
          background: 'linear-gradient(135deg, #f43f5e 0%, #e11d48 100%)',
          color: '#fff',
          border: '1px solid rgba(255, 255, 255, 0.3)',
          borderRadius: '50%',
          width: '24px',
          height: '24px',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '11px',
          zIndex: 10,
          boxShadow: '0 0 12px rgba(225, 29, 72, 0.4)'
        }}
      >
        {isCollapsed ? '❯' : '❮'}
      </button>

      <div>
        {/* Marca / Logo Red'elicias */}
        <div className="sidebar-brand" style={{ padding: '20px 16px', overflow: 'hidden', whiteSpace: 'nowrap' }}>
          <span>🍓</span> {!isCollapsed && "Red'elicias"}
        </div>

        {/* Navegação */}
        <nav className="sidebar-nav">
          <NavLink 
            to="/" 
            end 
            className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
            title={isCollapsed ? "Quadro" : ""}
          >
            📁 {!isCollapsed && ' Quadro'}
          </NavLink>

          <NavLink 
            to="/tasks" 
            className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
            title={isCollapsed ? "Tarefas" : ""}
          >
            ✅ {!isCollapsed && ' Tarefas'}
          </NavLink>

          <NavLink 
            to="/users" 
            className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
            title={isCollapsed ? "Usuários" : ""}
          >
            👥 {!isCollapsed && ' Usuários'}
          </NavLink>

          {/* 💰 Módulo Financeiro */}
          <NavLink 
            to="/finance" 
            className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
            title={isCollapsed ? "Financeiro" : ""}
          >
            💰 {!isCollapsed && ' Financeiro'}
          </NavLink>

          <NavLink 
            to="/docs" 
            className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
            title={isCollapsed ? "Docs" : ""}
          >
            📄 {!isCollapsed && ' Docs'}
          </NavLink>

          <NavLink 
            to="/chat" 
            className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
            title={isCollapsed ? "Chat" : ""}
          >
            💬 {!isCollapsed && ' Chat'}
          </NavLink>

          {/* Botão de Produtos */}
          <button 
            onClick={(e) => {
              e.preventDefault();
              if (onProductsClick) onProductsClick();
            }}
            className="sidebar-link"
            title={isCollapsed ? "Produtos" : ""}
            style={{ 
              background: 'none', 
              border: 'none', 
              textAlign: 'left', 
              cursor: 'pointer', 
              width: '100%',
              fontFamily: 'inherit',
              fontSize: 'inherit',
              display: 'flex',
              alignItems: 'center',
              padding: '10px 14px'
            }}
          >
            🎁 {!isCollapsed && ' Produtos'}
          </button>
        </nav>
      </div>

      {/* Rodapé / Usuário */}
      <div className="sidebar-footer" style={{ overflow: 'hidden' }}>
        <div className="avatar" style={{ background: user?.color || '#e11d48' }}>
          {initials(user?.name)}
        </div>
        
        {!isCollapsed && (
          <>
            <span className="sidebar-user-name" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user?.name}
            </span>
            <button className="sidebar-logout" onClick={logout} title="Sair">
              Sair
            </button>
          </>
        )}
      </div>
    </aside>
  );
}
