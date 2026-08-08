// Red'elicias Sidebar Component - Liquid Glass Style (com Suporte a RBAC, Estoque, Insumos e Logo)
import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const initials = (name = '') =>
  name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

export default function Sidebar() {
  const { user, logout } = useAuth();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [imgError, setImgError] = useState(false); // Estado para capturar erro da imagem do logo

  // 🛡️ Identifica se o usuário é Administrador
  const isAdmin = user?.is_admin || user?.role === 'ADMIN' || user?.role === 'admin';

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
        <div 
          className="sidebar-brand" 
          style={{ 
            padding: '18px 16px', 
            overflow: 'hidden', 
            whiteSpace: 'nowrap',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            minHeight: '60px'
          }}
        >
          {!imgError ? (
            <img 
              src="/image_fc32cc.jpg" 
              alt="Red'elicias" 
              className="sidebar-logo"
              onError={() => setImgError(true)} // Se falhar ao carregar a imagem, muda pro emoji
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                objectFit: 'cover',
                flexShrink: 0
              }} 
            />
          ) : (
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: 'rgba(225, 29, 72, 0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '18px',
              flexShrink: 0
            }}>
              🍓
            </div>
          )}

          {!isCollapsed && (
            <span style={{ 
              fontWeight: '700', 
              fontSize: '16px', 
              color: '#ffffff',
              letterSpacing: '0.5px'
            }}>
              Red'elicias
            </span>
          )}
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

          {/* 🔐 💰 Módulo Financeiro EXCLUSIVO para ADMIN */}
          {isAdmin && (
            <NavLink 
              to="/finance" 
              className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
              title={isCollapsed ? "Financeiro" : ""}
            >
              💰 {!isCollapsed && ' Financeiro'}
            </NavLink>
          )}

          {/* 🍓 Módulo Produtos */}
          <NavLink 
            to="/products" 
            className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
            title={isCollapsed ? "Produtos" : ""}
          >
            🍓 {!isCollapsed && ' Produtos'}
          </NavLink>

          {/* 📦 Módulo Estoque */}
          <NavLink 
            to="/stock" 
            className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
            title={isCollapsed ? "Estoque" : ""}
          >
            📦 {!isCollapsed && ' Estoque'}
          </NavLink>

          {/* 🧪 Módulo Insumos / Materiais */}
          <NavLink 
            to="/ingredients" 
            className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
            title={isCollapsed ? "Insumos" : ""}
          >
            🧪 {!isCollapsed && ' Insumos'}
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
        </nav>
      </div>

      {/* Rodapé / Usuário */}
      <div className="sidebar-footer" style={{ overflow: 'hidden' }}>
        <div className="avatar" style={{ background: user?.color || '#e11d48' }}>
          {initials(user?.name)}
        </div>
        
        {!isCollapsed && (
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, marginLeft: '8px' }}>
            <span className="sidebar-user-name" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: 'bold' }}>
              {user?.name}
            </span>
            <span style={{ fontSize: '10px', opacity: 0.75, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              {isAdmin ? '👑 Admin' : '👤 Equipe'}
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
