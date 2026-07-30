import axios from 'axios';

// Cria a instância do Axios apontando para o seu Back-end no Render/Local
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
});

// 🔒 Interceptor: Anexa o Token JWT em TODAS as requisições enviadas ao servidor
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('@Redelicias:token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => {
  return Promise.reject(error);
});

// 🚨 Interceptor: Trata erros globais (ex: Token Expirado/Inválido -> Desloga o usuário)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      // Se receber 401 (Não Autorizado), limpa o token e redireciona para o login
      localStorage.removeItem('@Redelicias:token');
      localStorage.removeItem('@Redelicias:user');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
