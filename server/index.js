const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const jwt = require('jsonwebtoken');

// Importa a conexão e a função de inicialização do banco
const { query, initDb } = require('./db');
const db = { query }; // Wrapper para manter a compatibilidade com o resto do código
const { requireAuth, requireRole } = require('./middleware/requireAuth');

// Importações de rotas principais
const authRoutes = require('./routes/auth');
const boardRoutes = require('./routes/board'); // 💡 Contém /products, /tasks, /columns, etc.
const docsRoutes = require('./routes/docs');
const userRoutes = require('./routes/user');

// 🆕 MÓDULO COMPANIES (Sprint 5/6)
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

const JWT_SECRET = process.env.JWT_SECRET || 'redelicias_erp_secret_key_2026';
const PORT = process.env.PORT || 4000;

const app = express();
const server = http.createServer(app);

// Configuração do Socket.io para comunicação em tempo real
const io = new Server(server, { 
  cors: { 
    origin: process.env.CLIENT_URL || 'http://localhost:5173', 
    credentials: true 
  } 
});

// Middleware de CORS
app.use(cors({ 
  origin: process.env.CLIENT_URL || 'http://localhost:5173', 
  credentials: true 
}));

// Aumento do limite para upload de imagens / arquivos (Base64 até 50MB)
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Servir arquivos estáticos
app.use('/uploads', express.static(path.join(__dirname, 'public/uploads')));
app.use(express.static(path.join(__dirname, '../client/dist')));

// ----------------------------------------------------------------------------
// 📌 ROTAS DA API REST (JWT PROTECTED)
// ----------------------------------------------------------------------------

// 🟢 Rota Pública (Login, Cadastro e /me)
app.use('/api/auth', authRoutes);

// 🏢 MÓDULO COMPANIES (Isolado e pronto para a Sprint 6)
app.use('/companies', companiesRoutes);
app.use('/api/companies', companiesRoutes); // Mapeado em ambos os caminhos para flexibilidade de testes

// 🔒 Rotas Protegidas (Exigem Token JWT Válido)
app.use('/api/board', requireAuth, boardRoutes);
app.use('/api/products', requireAuth, boardRoutes); // 💡 Mapeia /api/products para utilizar boardRoutes também
app.use('/api/docs', requireAuth, docsRoutes);
app.use('/api/users', requireAuth, userRoutes);

// 📊 Rota do Dashboard Gerencial (KPIs)
if (dashboardRoutes) {
  app.use('/api/dashboard', requireAuth, dashboardRoutes);
}

// 📦 Rotas do ERP: Estoque e Ficha Técnica
if (ingredientsRoutes) {
  app.use('/api/ingredients', requireAuth, ingredientsRoutes);
}
if (productIngredientsRoutes) {
  app.use('/api/product-ingredients', requireAuth, productIngredientsRoutes);
}

// 👑 ROTA RESTRITA: Módulo Financeiro exclusivo para ADMIN / GERENTE
if (financeRoutes) {
  app.use('/api/finance', requireAuth, requireRole(['ADMIN', 'GERENTE']), financeRoutes);
}

// 💬 Histórico do Chat em Tempo Real
app.get('/api/chat/:channel/history', requireAuth, async (req, res) => {
  try {
    const historyQuery = `
      SELECT messages.*, users.name as user_name, users.color as user_color
      FROM messages 
      JOIN users ON messages.user_id = users.id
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
});

// SPA Catch-All: Entrega o index.html do React para qualquer rota do front-end
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api') && !req.path.startsWith('/companies')) {
    res.sendFile(path.join(__dirname, '../client/dist/index.html'), (err) => {
      if (err) res.status(404).send('Build do React não encontrado.');
    });
  }
});

// ----------------------------------------------------------------------------
// ⚡ WEBSOCKETS (SOCKET.IO COM AUTENTICAÇÃO JWT)
// ----------------------------------------------------------------------------

// Middleware de Autenticação JWT para WebSockets
io.use((socket, next) => {
  const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.split(' ')[1];

  if (!token) {
    return next(new Error('Autenticação WebSocket negada. Token não fornecido.'));
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    socket.user = decoded; // Injeta os dados do usuário no Socket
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

  // Envio de Mensagem / Arquivos no Chat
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
        insertedId = dbRes.rows[0].id;
      } catch (dbErr) {
        console.warn('⚠️ Nota da base de dados no chat:', dbErr.message);
      }

      const message = {
        id: insertedId,
        channel: targetChannel,
        content: textContent,
        file: file || null,
        user_id: user.id,
        user_name: user.name,
        user_color: user.color || '#e11d48',
        created_at: new Date().toISOString(),
      };

      io.to(targetChannel).emit('chat:message', message);
    } catch (err) {
      console.error('❌ Erro ao processar mensagem no chat:', err);
    }
  });

  // Exclusão de mensagens em tempo real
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
// 🚀 INICIALIZAÇÃO DO BANCO E SERVIDOR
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
