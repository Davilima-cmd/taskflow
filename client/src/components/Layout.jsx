import { useEffect, useState } from 'react';
import Sidebar from './Sidebar';
import Header from './Header';

const STORAGE_KEY = '@Redelicias:sidebar-collapsed';

/**
 * Shell de layout do ERP.
 * Estrutura fiel à referência visual (Kinetic ERP):
 *   <aside fixo 256px> + <div com margem> + <header fixo 64px> + <main>
 * Referência: frontend_html_reference/HTML DO FRONT/Image 5/7/9/13.html
 */
export default function Layout({ children }) {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0');
    } catch {
      /* armazenamento indisponível — segue sem persistir */
    }
  }, [collapsed]);

  // Trava o scroll do documento quando o drawer mobile está aberto
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  return (
    <div className="app-shell">
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
      />

      <div className={`k-shell-body ${collapsed ? 'is-collapsed' : ''}`}>
        <Header
          collapsed={collapsed}
          onOpenMenu={() => setMobileOpen(true)}
          onToggleCollapse={() => setCollapsed((prev) => !prev)}
        />

        <main className="k-main">{children}</main>
      </div>

      {mobileOpen && (
        <button
          type="button"
          className="k-scrim"
          aria-label="Fechar menu de navegação"
          onClick={() => setMobileOpen(false)}
        />
      )}
    </div>
  );
}