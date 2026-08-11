import axios from 'axios';

// Instância do Axios apontando para a base da API (Variável de ambiente ou fallback local)
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 15000, // Timeout padrão de 15s para evitar requisições pendentes indefinidamente
});

// 🔒 Interceptor de Requisição: Anexa o Token JWT se existente
api.interceptors.request.use(
  (config) => {
    const rawToken = localStorage.getItem('@Redelicias:token');

    if (rawToken) {
      // Limpa aspas extras que possam vir acidentalmente do JSON.stringify
      const token = rawToken.replace(/^"(.*)"$/, '$1').trim();
      
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// 🚨 Interceptor de Resposta: Trata expiração e não autorização globalmente
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response ? error.response.status : null;

    // Se a sessão expirou ou o token for inválido (401 Unauthenticated)
    if (status === 401) {
      // Limpa dados de autenticação armazenados
      localStorage.removeItem('@Redelicias:token');
      localStorage.removeItem('@Redelicias:user');
      sessionStorage.clear();

      // Redireciona para o login apenas se não estiver na página de login
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        const currentPath = encodeURIComponent(window.location.pathname + window.location.search);
        window.location.href = `/login?redirect=${currentPath}`;
      }
    }

    return Promise.reject(error);
  }
);

export default api;
