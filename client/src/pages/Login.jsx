import { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api'; // Certifique-se de importar a sua instância personalizada do Axios!

const AuthContext = createContext({});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // 🔄 Carrega o usuário ao iniciar a aplicação
  useEffect(() => {
    const storedToken = localStorage.getItem('@Redelicias:token');
    const storedUser = localStorage.getItem('@Redelicias:user');

    if (storedToken && storedUser) {
      setUser(JSON.parse(storedUser));
    }
    setLoading(false);
  }, []);

  // 🔑 Função de Login
  const login = async (email, password) => {
    try {
      const response = await api.post('/auth/login', { email, password });
      const { token, user: userData } = response.data;

      // 💡 GRAVAÇÃO COM A CHAVE CORRETA EXIGIDA PELO INTERCEPTOR
      localStorage.setItem('@Redelicias:token', token);
      localStorage.setItem('@Redelicias:user', JSON.stringify(userData));

      setUser(userData);
      return response.data;
    } catch (err) {
      const msg = err.response?.data?.error || 'Erro ao realizar login.';
      throw new Error(msg);
    }
  };

  // 📝 Função de Registro/Cadastro
  const register = async (name, email, password) => {
    try {
      const response = await api.post('/auth/register', { name, email, password });
      const { token, user: userData } = response.data;

      // 💡 GRAVAÇÃO COM A CHAVE CORRETA
      localStorage.setItem('@Redelicias:token', token);
      localStorage.setItem('@Redelicias:user', JSON.stringify(userData));

      setUser(userData);
      return response.data;
    } catch (err) {
      const msg = err.response?.data?.error || 'Erro ao criar conta.';
      throw new Error(msg);
    }
  };

  // 🚪 Função de Logout
  const logout = () => {
    localStorage.removeItem('@Redelicias:token');
    localStorage.removeItem('@Redelicias:user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, register, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
