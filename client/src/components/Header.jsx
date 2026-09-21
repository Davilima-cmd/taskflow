import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import api from '../services/api';

/**
 * Header fixo (64px) do ERP — fiel a frontend_html_reference/HTML DO FRONT
 * (Image 5/7/9/13): chip de unidade, busca, chip de status do sistema,
 * botão de notificações, ação primária âmbar e bloco de usuário.
 *
 * Os controles interativos usam dados REAIS:
 *  · busca   -> salto rápido para os módulos reais do ERP
 *  · alertas -> /api/dashboard/kpis (financeAlerts)
 */

const QUICK_LINKS = [
  { to: '/', label: 'Dashboard', icon: 'grid_view' },
  { to: '/pedidos', label: 'Pedidos', icon: 'view_kanban' },
  { to: '/pdv', label: 'PDV', icon: 'point_of_sale' },
  { to: '/catalogo', label: 'Catálogo', icon: 'inventory_2' },
  { to: '/vendedores', label: 'Vendedores', icon: 'groups' },
  { to: '/financeiro', label: 'Financeiro', icon: 'account_balance_wallet' },
  { to: '/users', label: 'Usuários', icon: 'manage_accounts' },
  { to: '/autoatendimento', label: 'Autoatendimento', icon: 'qr_code_scanner' },
  { to: '/chat', label: 'Chat', icon: 'forum' },
  { to: '/settings', label: 'Integrações', icon: 'hub' },
];

const normalize = (value = '') =>
  value
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const fmtBRL = (value) =>
  Number(value || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });

export default function Header({ onOpenMenu, onToggleCollapse }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const [alertsLoaded, setAlertsLoaded] = useState(false);

  const searchRef = useRef(null);
  const alertsRef = useRef(null);

  const isAdmin = Boolean(user?.is_admin || user?.role === 'ADMIN' || user?.role === 'admin');
  const displayName = user?.name || 'Usuário';
  const avatarLetter = displayName.charAt(0).toUpperCase();

  // Alertas financeiros reais (contas em atraso) usados no sino do header
  useEffect(() => {
    let active = true;

    async function loadAlerts() {
      try {
        const { data } = await api.get('/dashboard/kpis');
        const list = Array.isArray(data?.financeAlerts) ? data.financeAlerts : [];
        if (active) setAlerts(list);
      } catch {
        if (active) setAlerts([]);
      } finally {
        if (active) setAlertsLoaded(true);
      }
    }

    loadAlerts();
    return () => {
      active = false;
    };
  }, []);

  // Fecha os popovers ao clicar fora
  useEffect(() => {
    function handleClickOutside(event) {
      if (searchRef.current && !searchRef.current.contains(event.target)) setSearchOpen(false);
      if (alertsRef.current && !alertsRef.current.contains(event.target)) setAlertsOpen(false);
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const matches = useMemo(() => {
    const term = normalize(query);
    if (!term) return [];
    return QUICK_LINKS.filter((link) => normalize(link.label).includes(term)).slice(0, 6);
  }, [query]);

  const goTo = (path) => {
    setQuery('');
    setSearchOpen(false);
    setAlertsOpen(false);
    navigate(path);
  };

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    if (matches.length > 0) goTo(matches[0].to);
  };

  const pendingAlerts = alerts.filter(
    (item) => String(item?.status || '').toUpperCase() === 'ATRASADO',
  );

  return (
    <header className="k-header">
      <div className="k-header-left">
        {/* Menu mobile + recolher */}
        <button
          type="button"
          className="k-icon-btn k-menu-btn"
          onClick={onOpenMenu}
          aria-label="Abrir menu de navegação"
          title="Abrir menu"
        >
          <span className="ms">menu</span>
        </button>

        <button
          type="button"
          className="k-icon-btn k-menu-btn"
          onClick={onToggleCollapse}
          aria-label="Recolher ou expandir o menu"
          title="Recolher / expandir menu"
        >
          <span className="ms">menu_open</span>
        </button>

        {/* Chip de unidade / perfil de acesso */}
        <div className="k-unit-chip" title="Perfil de acesso na unidade">
          <span className="ms ms-18">domain</span>
          <b>{isAdmin ? 'Operação / Administrador' : 'Operação / Membro'}</b>
          <span className="ms ms-16">unfold_more</span>
        </div>

        {/* Busca rápida real entre os módulos do ERP */}
        <form className="k-search" onSubmit={handleSearchSubmit} ref={searchRef} role="search">
          <span className="ms ms-18">search</span>
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSearchOpen(true);
            }}
            onFocus={() => setSearchOpen(true)}
            placeholder="Ir para módulo (pedidos, PDV, catálogo...)"
            aria-label="Buscar módulo do sistema"
          />

          {searchOpen && query.trim() !== '' && (
            <div className="k-search-results">
              {matches.length === 0 ? (
                <div className="k-empty">Nenhum módulo encontrado.</div>
              ) : (
                matches.map((link) => (
                  <button key={link.to} type="button" onClick={() => goTo(link.to)}>
                    <span className="ms ms-18">{link.icon}</span>
                    <span>{link.label}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </form>
      </div>

      <div className="k-header-right">
        {/* Status do sistema */}
        <div className="k-badge-stable" title="Sessão autenticada e conectada">
          <span className="k-dot" />
          <span>Sessão ativa</span>
        </div>

        {/* Alternância de tema (claro/escuro Kinetic) */}
        <button
          type="button"
          className="k-icon-btn"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
          aria-label="Alternar tema"
        >
          <span className="ms">{theme === 'dark' ? 'light_mode' : 'dark_mode'}</span>
        </button>

        {/* Notificações — alertas financeiros reais */}
        <div className="k-popover-anchor" ref={alertsRef}>
          <button
            type="button"
            className="k-icon-btn"
            onClick={() => setAlertsOpen((prev) => !prev)}
            title="Alertas financeiros"
            aria-label="Alertas financeiros"
          >
            <span className="ms">notifications</span>
            {pendingAlerts.length > 0 && <span className="k-icon-dot" />}
          </button>

          {alertsOpen && (
            <div className="k-popover">
              <h3>Alertas financeiros</h3>

              {!alertsLoaded ? (
                <div className="k-empty">Carregando...</div>
              ) : alerts.length === 0 ? (
                <div className="k-empty">Nenhum alerta financeiro pendente.</div>
              ) : (
                <>
                  {alerts.slice(0, 5).map((alert, index) => {
                    const isOverdue = String(alert?.status || '').toUpperCase() === 'ATRASADO';
                    return (
                      <div className="k-popover-item" key={`${alert?.type}-${alert?.status}-${index}`}>
                        <div className="info">
                          <strong>{alert?.type || 'LANÇAMENTO'}</strong>
                          <span>{alert?.status || 'SEM STATUS'}</span>
                        </div>
                        <span className={`k-pill ${isOverdue ? 'danger' : 'warn'}`}>
                          {fmtBRL(alert?.total)}
                        </span>
                      </div>
                    );
                  })}

                  <button type="button" className="k-popover-link" onClick={() => goTo('/financeiro')}>
                    Abrir módulo financeiro
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Ação primária */}
        <button
          type="button"
          className="k-btn primary"
          onClick={() => navigate('/pdv')}
          title="Registrar novo pedido no PDV"
        >
          <span className="ms ms-18">add</span>
          <span>Novo Pedido</span>
        </button>

        <div className="k-divider-v" />

        {/* Usuário */}
        <div className="k-user-block">
          <div className="k-avatar">{avatarLetter}</div>
          <div className="k-user-text">
            <strong>{displayName}</strong>
            <span>{isAdmin ? 'Administrador' : 'Membro'}</span>
          </div>
        </div>

        <button
          type="button"
          className="k-icon-btn"
          onClick={logout}
          title="Sair do sistema"
          aria-label="Sair do sistema"
        >
          <span className="ms">logout</span>
        </button>
      </div>
    </header>
  );
}