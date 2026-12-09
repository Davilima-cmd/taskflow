import React, { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

// Contextos
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';

// Layout do Design System
import Layout from './components/Layout.jsx';

// Páginas — ERP modular (Fase 1: Docs/Insumos/Estoque removidos)
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Board from './pages/Board.jsx';
import Tasks from './pages/Tasks.jsx';
import Chat from './pages/Chat.jsx';
import Catalogo from './pages/Catalogo.jsx';
import Financeiro from './pages/Financeiro.jsx';
import Vendedores from './pages/Vendedores.jsx';
import Pdv from './pages/Pdv.jsx';
import AutoAtendimento from './pages/AutoAtendimento.jsx';
import Settings from './pages/Settings.jsx';
import UserControl from './pages/UserControl.jsx';
import SelfOrder from './pages/SelfOrder.jsx';
// Páginas montadas na reconciliação (Passos 4, 5 e 7): o código das
// páginas já existia; faltavam as rotas (e os itens de menu no Sidebar).
import Balanco from './pages/Balanco.jsx';
import Conciliacao from './pages/Conciliacao.jsx';
import RelatoriosFinanceiros from './pages/RelatoriosFinanceiros.jsx';
import Cozinha from './pages/Cozinha.jsx';
import Motorista from './pages/Motorista.jsx';

// Componente para proteger rotas autenticadas
function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="k-loading">
        <div className="k-spinner" />
        <span>Carregando Red&apos;elicias...</span>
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

      {/* Rota Pública — autoatendimento do cliente (sem login) */}
      <Route path="/pedir" element={<SelfOrder />} />

      {/* Rotas Protegidas dentro do Layout Shell */}
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/pedidos" element={<Board />} />
              <Route path="/tasks" element={<Tasks />} />
              <Route path="/chat" element={<Chat />} />
              <Route path="/catalogo" element={<Catalogo />} />
              <Route path="/products" element={<Navigate to="/catalogo" replace />} />
              <Route path="/vendedores" element={<Vendedores />} />
              <Route path="/pdv" element={<Pdv />} />
              <Route path="/autoatendimento" element={<AutoAtendimento />} />
              <Route path="/users" element={<UserControl />} />
              <Route path="/financeiro" element={<Financeiro />} />
              <Route path="/finance" element={<Navigate to="/financeiro" replace />} />
              <Route path="/financeiro/conciliacao" element={<Conciliacao />} />
              <Route path="/financeiro/relatorios" element={<RelatoriosFinanceiros />} />
              <Route path="/balanco" element={<Balanco />} />
              <Route path="/cozinha" element={<Cozinha />} />
              <Route path="/motorista" element={<Motorista />} />
              <Route path="/settings" element={<Settings />} />
              {/* Rotas legadas removidas (Fase 1) */}
              <Route path="/docs" element={<Navigate to="/" replace />} />
              <Route path="/stock" element={<Navigate to="/catalogo" replace />} />
              <Route path="/ingredients" element={<Navigate to="/catalogo" replace />} />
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
