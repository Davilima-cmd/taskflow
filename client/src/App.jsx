import { Routes, Route, Navigate } from 'react-router-dom';
import { useEffect } from 'react';

// Contextos
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';

// Layout do Design System
import Layout from './components/Layout.jsx';

// Páginas (Garantindo extensão .jsx em todas)
import Login from './pages/Login.jsx';
import Board from './pages/Board.jsx';
import Tasks from './pages/Tasks.jsx';
import Docs from './pages/Docs.jsx';
import Chat from './pages/Chat.jsx';
import Products from './pages/Products.jsx';
import Stock from './pages/Stock.jsx';
import Ingredients from './pages/Ingredients.jsx';
import Settings from './pages/Settings.jsx';     // 👈 Adicionado .jsx
import Finance from './pages/Finance.jsx';       // 👈 Adicionado .jsx
import UserControl from './pages/UserControl.jsx'; // 👈 Adicionado .jsx

function Shell() {
  const { user, loading } = useAuth();

  // Atualiza o título da aba do navegador para Red'elicias
  useEffect(() => {
    document.title = "Red'elicias — ERP Gerencial";
  }, []);

  if (loading) {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100vh',
        background: '#0f0f12',
        color: '#fff',
        fontFamily: 'sans-serif'
      }}>
        <span>Carregando Red'elicias...</span>
      </div>
    );
  }

  // Se o usuário não estiver autenticado, exibe a tela de Login sem o Layout Shell
  if (!user) return <Login />;

  return (
    <Layout>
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
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Layout>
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
