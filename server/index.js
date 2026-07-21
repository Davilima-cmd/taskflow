const express = require('express');
const session = require('express-session');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const db = require('./db');
const authRoutes = require('./routes/auth');
const boardRoutes = require('./routes/board');
const docsRoutes = require('./routes/docs');
const productsRouter = require('./routes/products');
const usersRoutes = require('./routes/users');
const financeRoutes = require('./routes/finance');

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
app.use(express.json());
app.use(sessionMiddleware);
app.use('/uploads', express.static(path.join(__dirname, 'public/uploads')));

app.use('/api/auth', authRoutes);
app.use('/api/board', boardRoutes);
app.use('/api/docs', docsRoutes);
app.use('/api/board/products', productsRouter);
app.use('/api/users', usersRoutes);
app.use('/api/finance', financeRoutes);

// Compartilha a sessão do Express com o Socket.io
io.engine.use(sessionMiddleware);

io.on('connection', (socket) => {
  const session = socket.request.session;

  socket.on('join', (channel) => {
    socket.join(channel);
  });

  // Corrigido para async/await e sintaxe do Postgres ($1, $2...)
  socket.on('chat:message', async ({ channel, content }) => {
    const user = session.user;
    if (!user || !content || !content.trim()) return;

    const targetChannel = channel || 'geral';
    const textContent = content.trim();

    try {
      // Inserção no Postgres usando RETURNING id
      const insertQuery = `
        INSERT INTO messages (channel, user_id, content) 
        VALUES ($1, $2, $3) 
        RETURNING id
      `;
      const res = await db.query(insertQuery, [targetChannel, user.id, textContent]);
      const insertedId = res.rows[0].id;

      const message = {
        id: insertedId,
        channel: targetChannel,
        content: textContent,
        user_id: user.id,
        user_name: user.name,
        user_color: user.color,
        created_at: new Date().toISOString(),
      };

      io.to(targetChannel).emit('chat:message', message);
    } catch (err) {
      console.error('❌ Erro ao salvar mensagem no chat:', err);
    }
  });
});

// Busca do histórico corrigida com async/await e sintaxe do Postgres ($1)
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
  console.log(`TaskFlow server rodando com sucesso!`);
});
