import { Routes, Route, Navigate } from 'react-router-dom';
import { useState } from 'react'; // Importamos o useState
import { AuthProvider, useContext, useAuth } from './context/AuthContext.jsx';
import Sidebar from './components/Sidebar.jsx';
import ProductsModal from './components/ProductsModal.jsx'; // Importamos o novo Modal
import Login from './pages/Login.jsx';
import Board from './pages/Board.jsx';
import Tasks from './pages/Tasks.jsx';
import Docs from './pages/Docs.jsx';
import Chat from './pages/Chat.jsx';
import Settings from './pages/Settings';
import Finance from './pages/Finance'; // Se a página Finance existir

function Shell() {
  const { user, loading } = useAuth();
  // Estado para controlar a exibição do Modal de Produtos
  const [showProductsModal, setShowProductsModal] = useState(false);

  if (loading) return null;
  if (!user) return <Login />;

  return (
    <div className="app-shell">
      {/* Passamos a prop onProductsClick para a Sidebar */}
      <Sidebar onProductsClick={() => setShowProductsModal(true)} />
      
      <main className="main">
        <Routes>
          <Route path="/" element={<Board />} />
          <Route path="/tasks" element={<Tasks />} />
          <Route path="/docs" element={<Docs />} />
          <Route path="/chat" element={<Chat />} />
          <Route path="*" element={<Navigate to="/" />} />
          <Route path="/finance" element={<Finance />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </main>

      {/* Renderizamos o modal se showProductsModal for true */}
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
