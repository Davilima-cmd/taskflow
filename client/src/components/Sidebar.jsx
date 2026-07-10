import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const initials = (name = '') =>
  name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

export default function Sidebar() {
  const { user, logout } = useAuth();

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <span>◆</span> TaskFlow
      </div>
      <nav className="sidebar-nav">
        <NavLink to="/" end className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}>
          🗂️ Quadro
        </NavLink>
        <NavLink to="/tasks" className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}>
          ✅ Tarefas
        </NavLink>
        <NavLink to="/docs" className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}>
          📄 Docs
        </NavLink>
        <NavLink to="/chat" className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}>
          💬 Chat
        </NavLink>
      </nav>
      <div className="sidebar-footer">
        <div className="avatar" style={{ background: user?.color }}>
          {initials(user?.name)}
        </div>
        <span className="sidebar-user-name">{user?.name}</span>
        <button className="sidebar-logout" onClick={logout} title="Sair">
          Sair
        </button>
      </div>
    </aside>
  );
}
