const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');

// Importa a conexão e a função de inicialização do banco
const { query, initDb, pool } = require('./db');
const db = { query }; // Wrapper de compatibilidade
const { requireAuth, requireRole } = require('./middleware/requireAuth');

// Importações de rotas principais
const authRoutes = require('./routes/auth');
const boardRoutes = require('./routes/board');
const docsRoutes = require('./routes/docs');
const userRoutes = require('./routes/user');

// Módulos
const companiesRoutes = require('./modules/companies/companiesRoutes');

// Função auxiliar para carregar rotas opcionais com segurança
const safeRequire = (routePath) => {
  try {
    return require(routePath);
  } catch (err) {
    console.warn(`⚠️ Rota opcional não encontrada (${routePath}). Ignorando...`);
    return null;
  }
};

const financeRoutes = safeRequire('./routes/finance');
const ingredientsRoutes = safeRequire('./routes/ingredients');
const productIngredientsRoutes = safeRequire('./routes/productIngredients');
const dashboardRoutes = safeRequire('./routes/dashboard');

// Validação de variáveis críticas
if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') {
  console.warn('⚠️ ALERTA DE SEGURANÇA: JWT_SECRET não definida no ambiente de produção!');
}

const JWT_SECRET = process.env.JWT_SECRET || 'redelicias_erp_secret_key_2026';
const PORT = process.env.PORT || 4000;

const app = express();
const server = http.createServer(app);

// Garante que o diretório de uploads exista no servidor
const uploadsDir = path.join(__dirname, 'public/uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configuração flexível de CORS para Produção e Desenvolvimento
const allowedOrigins = process.env.FRONTEND_URL ? process.env.FRONTEND_URL.split(',') : ['*'];

const corsOptions = {
  origin: (origin, callback) => {
    // Permite conexões sem origin (Postman/Mobile) ou requisições locais/desenvolvimento
    if (!origin || process.env.NODE_ENV !== 'production') return callback(null, true);
    if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(null, true); // Mantido permissivo conforme padrão atual do projeto
  },
  credentials: true
};

app.use(cors(corsOptions));

// Configuração do Socket.io com CORS alinhado
const io = new Server(server, { cors: corsOptions });

// Aumento do limite para upload (Imagens / Base64 até 50MB)
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Servir arquivos estáticos (Uploads do sistema e Build do React)
app.use('/uploads', express.static(uploadsDir));
app.use(express.static(path.join(__dirname, '../client/dist')));

// ----------------------------------------------------------------------------
// 🟢 ROTA DE HEALTH CHECK (Pings do Cron-job.org / Render)
// ----------------------------------------------------------------------------
app.get(['/health', '/ping'], (req, res) => {
  res.status(200).json({ status: 'OK', uptime: process.uptime(), timestamp: new Date() });
});

// ----------------------------------------------------------------------------
// 📌 ROTAS DA API REST (Duplo Mapeamento para garantir compatibilidade)
// ----------------------------------------------------------------------------

// 🟢 Auth (Login / Registro / Me)
app.use('/api/auth', authRoutes);
app.use('/auth', authRoutes);

// 🏢 Companies
app.use('/companies', companiesRoutes);
app.use('/api/companies', companiesRoutes);

// 🔒 Quadro, Tarefas, Pedidos e Produtos
app.use('/api/board', requireAuth, boardRoutes);
app.use('/board', requireAuth, boardRoutes);

app.use('/api/products', requireAuth, boardRoutes);
app.use('/products', requireAuth, boardRoutes);

app.use('/api/tasks', requireAuth, boardRoutes);
app.use('/tasks', requireAuth, boardRoutes);

app.use('/api/orders', requireAuth, boardRoutes);
app.use('/orders', requireAuth, boardRoutes);

// 📄 Documentos
app.use('/api/docs', requireAuth, docsRoutes);
app.use('/docs', requireAuth, docsRoutes);

// 👥 Usuários
app.use('/api/users', requireAuth, userRoutes);
app.use('/users', requireAuth, userRoutes);

// 📊 Dashboard
if (dashboardRoutes) {
  app.use('/api/dashboard', requireAuth, dashboardRoutes);
  app.use('/dashboard', requireAuth, dashboardRoutes);
}

// 📦 Insumos e Ficha Técnica
if (ingredientsRoutes) {
  app.use('/api/ingredients', requireAuth, ingredientsRoutes);
  app.use('/ingredients', requireAuth, ingredientsRoutes);
}
if (productIngredientsRoutes) {
  app.use('/api/product-ingredients', requireAuth, productIngredientsRoutes);
  app.use('/product-ingredients', requireAuth, productIngredientsRoutes);
}

// 💰 Financeiro
if (financeRoutes) {
  app.use('/api/finance', requireAuth, financeRoutes);
  app.use('/finance', requireAuth, financeRoutes);
}

// 💬 Chat - Histórico
const handleChatHistory = async (req, res) => {
  try {
    const historyQuery = `
      SELECT messages.*, users.name as user_name, users.color as user_color
      FROM messages 
      LEFT JOIN users ON messages.user_id = users.id
      WHERE channel = $1 
      ORDER BY messages.id ASC 
      LIMIT 200
    `;
    
    const result = await db.query(historyQuery, [req.params.channel]);
    return res.json(result.rows || []);
  } catch (err) {
    console.error('❌ Erro ao buscar histórico de mensagens:', err);
    return res.status(500).json({ error: 'Erro ao buscar histórico de mensagens.' });
  }
};

app.get('/api/chat/:channel/history', requireAuth, handleChatHistory);
app.get('/chat/:channel/history', requireAuth, handleChatHistory);

// 🌐 SPA Catch-All (Redireciona rotas de frontend para o index.html do React)
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/health') || req.path.startsWith('/ping')) {
    return next();
  }
  
  const indexPath = path.join(__dirname, '../client/dist/index.html');
  if (fs.existsSync(indexPath)) {
    return res.sendFile(indexPath);
  }
  return res.status(404).send('Servidor Ativo. Frontend (build do React) não encontrado na pasta client/dist.');
});

// ----------------------------------------------------------------------------
// ⚡ WEBSOCKETS (SOCKET.IO)
// ----------------------------------------------------------------------------

io.use((socket, next) => {
  const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.split(' ')[1];

  if (!token) {
    return next(new Error('Autenticação WebSocket negada. Token não fornecido.'));
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    socket.user = decoded;
    next();
  } catch (err) {
    return next(new Error('Token WebSocket inválido ou expirado.'));
  }
});

io.on('connection', (socket) => {
  const user = socket.user;

  socket.on('join', (channel) => {
    socket.join(channel);
  });

  socket.on('chat:message', async ({ channel, content, file }) => {
    if (!user || (!content && !file)) return;

    const targetChannel = channel || 'geral';
    const textContent = content ? content.trim() : '';

    try {
      let insertedId = Date.now();

      try {
        const insertQuery = `
          INSERT INTO messages (channel, user_id, content) 
          VALUES ($1, $2, $3) 
          RETURNING id
        `;
        const dbRes = await db.query(insertQuery, [targetChannel, user.id, textContent]);
        if (dbRes.rows && dbRes.rows[0]) {
          insertedId = dbRes.rows[0].id;
        }
      } catch (dbErr) {
        console.warn('⚠️ Nota da base de dados no chat:', dbErr.message);
      }

      const message = {
        id: insertedId,
        channel: targetChannel,
        content: textContent,
        file: file || null,
        user_id: user.id,
        user_name: user.name || 'Usuário',
        user_color: user.color || '#e11d48',
        created_at: new Date().toISOString(),
      };

      io.to(targetChannel).emit('chat:message', message);
    } catch (err) {
      console.error('❌ Erro ao processar mensagem no chat:', err);
    }
  });

  socket.on('chat:delete', async ({ id, channel }) => {
    if (!user || !id) return;

    try {
      try {
        const deleteQuery = `DELETE FROM messages WHERE id = $1 AND user_id = $2`;
        await db.query(deleteQuery, [id, user.id]);
      } catch (dbErr) {
        console.warn('⚠️ Nota ao deletar do banco:', dbErr.message);
      }

      io.to(channel || 'geral').emit('chat:deleted', { id });
    } catch (err) {
      console.error('❌ Erro ao deletar mensagem:', err);
    }
  });
});

// ----------------------------------------------------------------------------
// 🚀 INICIALIZAÇÃO E GRACEFUL SHUTDOWN
// ----------------------------------------------------------------------------
initDb()
  .then(() => {
    server.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 Red'elicias ERP Server rodando na porta ${PORT}!`);
    });
  })
  .catch((err) => {
    console.error('❌ Falha crítica ao inicializar o banco de dados:', err);
    process.exit(1);
  });

// Fechamento limpo de conexões ao encerrar a instância na nuvem
const shutdown = () => {
  console.log('⏳ Encerrando conexões com o servidor e o banco de dados...');
  server.close(() => {
    if (pool) {
      pool.end(() => {
        console.log('✓ Pool do PostgreSQL finalizado com sucesso.');
        process.exit(0);
      });
    } else {
      process.exit(0);
    }
  });
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
