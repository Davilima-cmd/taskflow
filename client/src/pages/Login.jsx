import { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const AuthContext = createContext({});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // 🔄 1. Valida e carrega a sessão ao iniciar/recarregar a aplicação
  useEffect(() => {
    async function loadStorageData() {
      const storedToken = localStorage.getItem('@Redelicias:token');
      const storedUser = localStorage.getItem('@Redelicias:user');

      if (storedToken && storedUser) {
        try {
          // Define o usuário temporariamente enquanto valida no backend
          setUser(JSON.parse(storedUser));

          // Valida se o token realmente continua válido no backend
          const response = await api.get('/auth/me');
          setUser(response.data.user);
          localStorage.setItem('@Redelicias:user', JSON.stringify(response.data.user));
        } catch (error) {
          console.warn('⚠️ Token expirado ou inválido. Limpando sessão...');
          logout();
        }
      }
      setLoading(false);
    }

    loadStorageData();
  }, []);

  // 🔑 2. Função de Login
  const login = async (email, password) => {
    try {
      const response = await api.post('/auth/login', { email, password });
      const { token, user: userData } = response.data;

      localStorage.setItem('@Redelicias:token', token);
      localStorage.setItem('@Redelicias:user', JSON.stringify(userData));

      setUser(userData);
      return userData;
    } catch (err) {
      const msg = err.response?.data?.error || 'Erro ao realizar login.';
      throw new Error(msg);
    }
  };

  // 📝 3. Função de Registro
  const register = async (name, email, password, role) => {
    try {
      const response = await api.post('/auth/register', { name, email, password, role });
      const { token, user: userData } = response.data;

      localStorage.setItem('@Redelicias:token', token);
      localStorage.setItem('@Redelicias:user', JSON.stringify(userData));

      setUser(userData);
      return userData;
    } catch (err) {
      const msg = err.response?.data?.error || 'Erro ao criar conta.';
      throw new Error(msg);
    }
  };

  // 🚪 4. Função de Logout
  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (err) {
      // Ignora erro de API no logout se o token já tiver expirado
    } finally {
      localStorage.removeItem('@Redelicias:token');
      localStorage.removeItem('@Redelicias:user');
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, signed: !!user, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
