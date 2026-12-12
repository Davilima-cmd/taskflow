import { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

/**
 * Sidebar fixa (256px) do ERP.
 * Estrutura e micro-interações fiéis a frontend_html_reference/HTML DO FRONT
 * (Image 5/7/9/13): marca âmbar, pills de navegação com Material Symbols,
 * marcador de rota ativa e bloco inferior com status + usuário.
 */

const NAV_GROUPS = [
  {
    title: 'Navegação Principal',
    items: [
      { to: '/', end: true, icon: 'grid_view', label: 'Dashboard', dot: true },
      { to: '/pedidos', icon: 'view_kanban', label: 'Pedidos' },
      { to: '/pdv', icon: 'point_of_sale', label: 'PDV' },
      { to: '/catalogo', icon: 'inventory_2', label: 'Catálogo' },
    ],
  },
  {
    title: 'Operação',
    items: [
      { to: '/vendedores', icon: 'groups', label: 'Vendedores' },
      { to: '/financeiro', icon: 'account_balance_wallet', label: 'Financeiro', adminOnly: true },
      { to: '/financeiro/conciliacao', icon: 'account_balance', label: 'Conciliação', adminOnly: true },
      { to: '/financeiro/relatorios', icon: 'assessment', label: 'Relatórios Financeiros', adminOnly: true },
      { to: '/users', icon: 'manage_accounts', label: 'Usuários' },
      { to: '/autoatendimento', icon: 'qr_code_scanner', label: 'Autoatendimento' },
      { to: '/chat', icon: 'forum', label: 'Chat' },
      { to: '/balanco', icon: 'fact_check', label: 'Balanço' },
      { to: '/cozinha', icon: 'restaurant', label: 'Cozinha' },
      { to: '/motorista', icon: 'local_shipping', label: 'Motorista' },
    ],
  },
  {
    title: 'Sistema',
    items: [
      { to: '/settings', icon: 'hub', label: 'Integrações', badge: 'API', badgeClass: 'neutral' },
    ],
  },
];

const initials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || '?';

export default function Sidebar({ collapsed = false, mobileOpen = false, onCloseMobile, onToggleCollapse }) {
  const { user, logout } = useAuth();
  const location = useLocation();

  const isAdmin = Boolean(user?.is_admin || user?.role === 'ADMIN' || user?.role === 'admin');

  // Fecha o drawer mobile sempre que a rota muda
  useEffect(() => {
    if (mobileOpen && onCloseMobile) onCloseMobile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const className = [
    'k-sidebar',
    collapsed ? 'is-collapsed' : '',
    mobileOpen ? 'is-open' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <aside className={className} aria-label="Navegação principal">
      <div className="k-nav-scroll">
        {/* Marca */}
        <div className="k-brand">
          <div className="k-brand-mark">
            <span className="ms ms-18">dataset</span>
          </div>
          {!collapsed && (
            <div className="k-brand-text">
              <strong>Red&apos;elicias</strong>
              <span>ERP Gerencial</span>
            </div>
          )}
        </div>

        {/* Grupos de navegação */}
        {NAV_GROUPS.map((group) => {
          const items = group.items.filter((item) => !item.adminOnly || isAdmin);
          if (items.length === 0) return null;

          return (
            <div key={group.title}>
              {!collapsed && <div className="k-nav-section">{group.title}</div>}
              <nav className="k-nav">
                {items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) => `k-nav-item${isActive ? ' active' : ''}`}
                  >
                    <span className="k-nav-label">
                      <span className="ms">{item.icon}</span>
                      {!collapsed && <span>{item.label}</span>}
                    </span>

                    {!collapsed && item.dot && <span className="k-nav-dot" />}
                    {!collapsed && item.badge && (
                      <span className={`k-nav-badge ${item.badgeClass || ''}`}>{item.badge}</span>
                    )}
                  </NavLink>
                ))}
              </nav>
            </div>
          );
        })}
      </div>

      {/* Rodapé: status, usuário e ações */}
      <div className="k-sidebar-foot">
        {!collapsed && (
          <div className="k-status-chip">
            <span className="lbl">
              <span className="k-dot pulse" />
              Sessão ativa
            </span>
            <span className="t-label-sm t-muted">{isAdmin ? 'Administrador' : 'Membro'}</span>
          </div>
        )}

        <div className="k-sidebar-user">
          <div className="k-avatar" title={user?.name || 'Usuário'}>
            {initials(user?.name)}
          </div>

          {!collapsed && (
            <div className="k-user-text">
              <strong>{user?.name || 'Usuário'}</strong>
              <span>{user?.email || (isAdmin ? 'Administrador' : 'Membro')}</span>
            </div>
          )}

          {!collapsed && (
            <button
              type="button"
              className="k-icon-btn k-icon-btn-plain"
              onClick={logout}
              title="Sair do sistema"
              aria-label="Sair do sistema"
            >
              <span className="ms ms-18">logout</span>
            </button>
          )}
        </div>

        <button
          type="button"
          className="k-icon-btn k-collapse-btn"
          onClick={onToggleCollapse}
          title={collapsed ? 'Expandir menu' : 'Recolher menu'}
          aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
        >
          <span className="ms ms-18">{collapsed ? 'chevron_right' : 'chevron_left'}</span>
        </button>
      </div>
    </aside>
  );
}