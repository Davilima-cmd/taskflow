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
const path = require('path');
app.use('/uploads', express.static(path.join(__dirname, 'public/uploads')));

app.use('/api/auth', authRoutes);
app.use('/api/board', boardRoutes);
app.use('/api/docs', docsRoutes);
app.use('/api/board/products', productsRouter);

// Compartilha a sessão do Express com o Socket.io
io.engine.use(sessionMiddleware);

io.on('connection', (socket) => {
  const session = socket.request.session;

  socket.on('join', (channel) => {
    socket.join(channel);
  });

  socket.on('chat:message', ({ channel, content }) => {
    const user = session.user;
    if (!user || !content || !content.trim()) return;

    const targetChannel = channel || 'geral';
    const textContent = content.trim();

    // Inserção assíncrona da mensagem no banco
    db.run(
      'INSERT INTO messages (channel, user_id, content) VALUES (?, ?, ?)',
      [targetChannel, user.id, textContent],
      function (err) {
        if (err) {
          console.error('Erro ao salvar mensagem no chat:', err);
          return;
        }

        const message = {
          id: this.lastID,
          channel: targetChannel,
          content: textContent,
          user_id: user.id,
          user_name: user.name,
          user_color: user.color,
          created_at: new Date().toISOString(),
        };

        io.to(targetChannel).emit('chat:message', message);
      }
    );
  });
});

// Busca do histórico de forma assíncrona
app.get('/api/chat/:channel/history', (req, res) => {
  if (!req.session.user) return res.status(401).json({ error: 'Não autenticado.' });

  db.all(
    `SELECT messages.*, users.name as user_name, users.color as user_color
     FROM messages JOIN users ON messages.user_id = users.id
     WHERE channel = ? ORDER BY messages.id ASC LIMIT 200`,
    [req.params.channel],
    (err, rows) => {
      if (err) return res.status(500).json({ error: 'Erro ao buscar histórico de mensagens.' });
      res.json(rows || []);
    }
  );
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`TaskFlow server rodando na rede local!`);
});
