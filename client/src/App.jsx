// Red'elicias App - Atualização de marca e rotas (Liquid Glass)
import { Routes, Route, Navigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import Sidebar from './components/Sidebar.jsx';
import ProductsModal from './components/ProductsModal.jsx';
import Login from './pages/Login.jsx';
import Board from './pages/Board.jsx';
import Tasks from './pages/Tasks.jsx';
import Docs from './pages/Docs.jsx';
import Chat from './pages/Chat.jsx';
import Settings from './pages/Settings';
import Finance from './pages/Finance';
import UserControl from './pages/UserControl';

function Shell() {
  const { user, loading } = useAuth();
  const [showProductsModal, setShowProductsModal] = useState(false);

  // Atualiza o título da aba do navegador para Red'elicias
  useEffect(() => {
    document.title = "Red'elicias — Gestão Inteligente";
  }, []);

  if (loading) return null;
  if (!user) return <Login />;

  return (
    <div className="app-shell">
      <Sidebar onProductsClick={() => setShowProductsModal(true)} />
      
      <main className="main">
        <Routes>
          <Route path="/" element={<Board />} />
          <Route path="/tasks" element={<Tasks />} />
          <Route path="/docs" element={<Docs />} />
          <Route path="/chat" element={<Chat />} />
          <Route path="/users" element={<UserControl />} />
          <Route path="/finance" element={<Finance />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>

      {showProductsModal && (
        <ProductsModal onClose={() => setShowProductsModal(false)} />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
