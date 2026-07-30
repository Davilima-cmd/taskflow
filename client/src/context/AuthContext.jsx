import { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // 1. Carrega a sessão do usuário ao iniciar o aplicativo
  useEffect(() => {
    async function loadStorageData() {
      const storedToken = localStorage.getItem('@Redelicias:token');
      const storedUser = localStorage.getItem('@Redelicias:user');

      if (storedToken && storedUser) {
        try {
          // Valida se o token ainda é válido no backend (/api/auth/me)
          const response = await api.get('/auth/me');
          setUser(response.data.user);
          localStorage.setItem('@Redelicias:user', JSON.stringify(response.data.user));
        } catch (error) {
          console.warn('⚠️ Sessão expirada ou token inválido. Efetuando logout...');
          logout();
        }
      }
      setLoading(false);
    }

    loadStorageData();
  }, []);

  // 2. Realiza o Login e armazena o Token JWT e Dados do Usuário
  async function login(email, password) {
    try {
      const response = await api.post('/auth/login', { email, password });
      const { user: userData, token } = response.data;

      // Salva no LocalStorage
      localStorage.setItem('@Redelicias:token', token);
      localStorage.setItem('@Redelicias:user', JSON.stringify(userData));

      setUser(userData);
      return userData;
    } catch (error) {
      const message = error.response?.data?.error || 'Erro ao realizar login.';
      throw new Error(message);
    }
  }

  // 3. Cadastra um novo usuário e já autentica
  async function register(name, email, password, role) {
    try {
      const response = await api.post('/auth/register', { name, email, password, role });
      const { user: userData, token } = response.data;

      // Salva no LocalStorage
      localStorage.setItem('@Redelicias:token', token);
      localStorage.setItem('@Redelicias:user', JSON.stringify(userData));

      setUser(userData);
      return userData;
    } catch (error) {
      const message = error.response?.data?.error || 'Erro ao criar conta.';
      throw new Error(message);
    }
  }

  // 4. Efetua o Logout limpando as chaves do LocalStorage
  async function logout() {
    try {
      await api.post('/auth/logout');
    } catch (err) {
      // Ignora erros no endpoint de logout
    } finally {
      localStorage.removeItem('@Redelicias:token');
      localStorage.removeItem('@Redelicias:user');
      setUser(null);
    }
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, signed: !!user }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
