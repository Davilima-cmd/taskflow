import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';

const AuthContext = createContext({});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Função centralizada para limpar storage e estado
  const clearAuthData = useCallback(() => {
    localStorage.removeItem('@Redelicias:token');
    localStorage.removeItem('@Redelicias:user');
    delete api.defaults.headers.common['Authorization'];
    setUser(null);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch (err) {
      // Ignora erro de requisição caso o token já esteja expirado
    } finally {
      clearAuthData();
    }
  }, [clearAuthData]);

  useEffect(() => {
    async function loadStorageData() {
      const storedToken = localStorage.getItem('@Redelicias:token');
      const storedUser = localStorage.getItem('@Redelicias:user');

      if (storedToken && storedUser) {
        try {
          // Injeta o token padrão no Axios
          api.defaults.headers.common['Authorization'] = `Bearer ${storedToken}`;
          setUser(JSON.parse(storedUser));

          // Valida a sessão com o servidor
          const response = await api.get('/auth/me');
          setUser(response.data.user);
          localStorage.setItem('@Redelicias:user', JSON.stringify(response.data.user));
        } catch (error) {
          console.warn('⚠️ Token expirado ou inválido. Limpando sessão...');
          clearAuthData();
        }
      }
      setLoading(false);
    }

    loadStorageData();
  }, [clearAuthData]);

  const login = async (email, password) => {
    try {
      const response = await api.post('/auth/login', { email, password });
      const { token, user: userData } = response.data;

      localStorage.setItem('@Redelicias:token', token);
      localStorage.setItem('@Redelicias:user', JSON.stringify(userData));

      // Atualiza cabeçalho do Axios
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;

      setUser(userData);
      return userData;
    } catch (err) {
      const msg = err.response?.data?.error || 'Erro ao realizar login.';
      throw new Error(msg);
    }
  };

  const register = async (name, email, password, role) => {
    try {
      const response = await api.post('/auth/register', { name, email, password, role });
      const { token, user: userData } = response.data;

      localStorage.setItem('@Redelicias:token', token);
      localStorage.setItem('@Redelicias:user', JSON.stringify(userData));

      // Atualiza cabeçalho do Axios
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;

      setUser(userData);
      return userData;
    } catch (err) {
      const msg = err.response?.data?.error || 'Erro ao criar conta.';
      throw new Error(msg);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, signed: !!user, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
