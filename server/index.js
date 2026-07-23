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

// Uso das rotas obrigatórias
app.use('/api/auth', authRoutes);
app.use('/api/board', boardRoutes);
app.use('/api/docs', docsRoutes);

// Registo correto da rota /api/products
app.use('/api/products', productsRouter);
app.use('/api/board/products', productsRouter); // Mantido por compatibilidade

app.use('/api/users', userRoutes);

// Uso das rotas opcionais
if (financeRoutes) app.use('/api/finance', financeRoutes);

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

app.get('/api/chat/:channel/history', async (req, res) => {
  if (!req.session.user) return res.status(401).json({ error: 'Não autenticado.' });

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
