import React, { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

// Contextos
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';

// Layout do Design System
import Layout from './components/Layout.jsx';

// Páginas
import Login from './pages/Login.jsx';
import Board from './pages/Board.jsx';
import Tasks from './pages/Tasks.jsx';
import Docs from './pages/Docs.jsx';
import Chat from './pages/Chat.jsx';
import Products from './pages/Products.jsx';
import Stock from './pages/Stock.jsx';
import Ingredients from './pages/Ingredients.jsx';
import Settings from './pages/Settings.jsx';
import Finance from './pages/Finance.jsx';
import UserControl from './pages/UserControl.jsx';

// Componente para proteger rotas autenticadas
function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-slate-950 text-slate-200 font-sans">
        <div className="flex items-center gap-3">
          <div className="w-5 h-5 border-2 border-rose-500 border-t-transparent rounded-full animate-spin"></div>
          <span className="text-sm font-medium">Carregando Red'elicias...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Layout>{children}</Layout>;
}

function Shell() {
  const { user } = useAuth();

  // Atualiza o título da aba do navegador para Red'elicias
  useEffect(() => {
    document.title = "Red'elicias — ERP Gerencial";
  }, []);

  return (
    <Routes>
      {/* Rota Pública */}
      <Route 
        path="/login" 
        element={user ? <Navigate to="/" replace /> : <Login />} 
      />

      {/* Rotas Protegidas dentro do Layout Shell */}
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <Routes>
              <Route path="/" element={<Board />} />
              <Route path="/tasks" element={<Tasks />} />
              <Route path="/docs" element={<Docs />} />
              <Route path="/chat" element={<Chat />} />
              <Route path="/products" element={<Products />} />
              <Route path="/stock" element={<Stock />} />
              <Route path="/ingredients" element={<Ingredients />} />
              <Route path="/users" element={<UserControl />} />
              <Route path="/finance" element={<Finance />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <Shell />
      </ThemeProvider>
    </AuthProvider>
  );
}
