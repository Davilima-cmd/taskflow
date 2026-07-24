const express = require('express');
const session = require('express-session');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const db = require('./db');

// Importações de rotas
const authRoutes = require('./routes/auth');
const boardRoutes = require('./routes/board');
const docsRoutes = require('./routes/docs');
const productsRouter = require('./routes/products');
const userRoutes = require('./routes/user');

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

// 📦 NOVAS ROTAS DO ERP (Passo 2)
const ingredientsRoutes = safeRequire('./routes/ingredients');
const productIngredientsRoutes = safeRequire('./routes/productIngredients');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { 
  cors: { 
    origin: process.env.CLIENT_URL || 'http://localhost:5173', 
    credentials: true 
  } 
});

const PORT = process.env.PORT || 4000;
const sessionMiddleware = session({
  secret: 'taskflow-super-secret-troque-isso-em-producao',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24 * 7 }, // 7 dias
});

app.use(cors({ 
  origin: process.env.CLIENT_URL || 'http://localhost:5173', 
  credentials: true 
}));

// Aumento do limite para aceitar envio de fotos (Base64) de até 50MB
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

app.use(sessionMiddleware);
app.use('/uploads', express.static(path.join(__dirname, 'public/uploads')));

// Servir os ficheiros estáticos do React
app.use(express.static(path.join(__dirname, '../client/dist')));

// 🛡️ Middlewares de Controle de Acesso (RBAC)
const requireAuth = (req, res, next) => {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: 'Sessão não encontrada. Faça login para continuar.' });
  }
  next();
};

const requireAdmin = (req, res, next) => {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: 'Sessão expirada. Faça login novamente.' });
  }

  const u = req.session.user;
  const isAdmin = u.is_admin || u.role === 'ADMIN' || u.role === 'admin';

  if (!isAdmin) {
    return res.status(403).json({ error: 'Acesso negado. Apenas administradores têm permissão para esta ação.' });
  }

  next();
};

// 📌 Rotas Públicas (Autenticação)
app.use('/api/auth', authRoutes);

// 📌 Rotas Protegidas (Exigem Login)
app.use('/api/board', requireAuth, boardRoutes);
app.use('/api/docs', requireAuth, docsRoutes);
app.use('/api/products', requireAuth, productsRouter);
app.use('/api/board/products', requireAuth, productsRouter);
app.use('/api/users', requireAuth, userRoutes);

// 📦 Rotas do ERP: Estoque e Ficha Técnica
if (ingredientsRoutes) {
  app.use('/api/ingredients', requireAuth, ingredientsRoutes);
}
if (productIngredientsRoutes) {
  app.use('/api/product-ingredients', requireAuth, productIngredientsRoutes);
}

// 🚨 ROTA RESTRITA: Apenas ADMIN pode acessar o Financeiro
if (financeRoutes) {
  app.use('/api/finance', requireAuth, requireAdmin, financeRoutes);
}

// Qualquer outra rota entrega o index.html do React (SPA)
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) {
    res.sendFile(path.join(__dirname, '../client/dist/index.html'), (err) => {
      if (err) res.status(404).send('Build do React não encontrado.');
    });
  }
});

// Compartilha a sessão do Express com o Socket.io
io.engine.use(sessionMiddleware);

io.on('connection', (socket) => {
  const session = socket.request.session;

  socket.on('join', (channel) => {
    socket.join(channel);
  });

  // Suporte a envio de fotos/ficheiros no Chat
  socket.on('chat:message', async ({ channel, content, file }) => {
    const user = session.user;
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
        const res = await db.query(insertQuery, [targetChannel, user.id, textContent]);
        insertedId = res.rows[0].id;
      } catch (dbErr) {
        console.warn('⚠️ Nota da base de dados:', dbErr.message);
      }

      const message = {
        id: insertedId,
        channel: targetChannel,
        content: textContent,
        file: file || null,
        user_id: user.id,
        user_name: user.name,
        user_color: user.color,
        created_at: new Date().toISOString(),
      };

      io.to(targetChannel).emit('chat:message', message);
    } catch (err) {
      console.error('❌ Erro ao processar mensagem no chat:', err);
    }
  });

  // 🗑️ Exclusão de mensagens em tempo real
  socket.on('chat:delete', async ({ id, channel }) => {
    const user = session.user;
    if (!user || !id) return;

    try {
      try {
        const deleteQuery = `DELETE FROM messages WHERE id = $1 AND user_id = $2`;
        await db.query(deleteQuery, [id, user.id]);
      } catch (dbErr) {
        console.warn('⚠️ Nota ao deletar do banco:', dbErr.message);
      }

      // Notifica todos na sala que a mensagem foi removida
      io.to(channel || 'geral').emit('chat:deleted', { id });
    } catch (err) {
      console.error('❌ Erro ao deletar mensagem:', err);
    }
  });
});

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

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Red'elicias server a rodar com sucesso na porta ${PORT}!`);
});
