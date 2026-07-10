import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext.jsx';

const CHANNEL = 'geral';
let socket;

export default function Chat() {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    fetch(`/api/chat/${CHANNEL}/history`, { credentials: 'include' })
      .then((r) => r.json())
      .then(setMessages);

    socket = io('/', { withCredentials: true });
    socket.emit('join', CHANNEL);
    socket.on('chat:message', (msg) => {
      setMessages((prev) => [...prev, msg]);
    });

    return () => socket.disconnect();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  function send(e) {
    e.preventDefault();
    if (!text.trim()) return;
    socket.emit('chat:message', { channel: CHANNEL, content: text });
    setText('');
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title"># {CHANNEL}</h1>
          <p className="page-subtitle">Chat em tempo real com todo o time.</p>
        </div>
      </div>

      <div className="chat-layout">
        <div className="chat-messages">
          {messages.length === 0 && <div className="empty-state">Nenhuma mensagem ainda. Diga oi!</div>}
          {messages.map((m) => (
            <div className="chat-message" key={m.id}>
              <div className="avatar" style={{ background: m.user_color }}>
                {m.user_name?.[0]?.toUpperCase()}
              </div>
              <div>
                <div className="chat-message-name">
                  {m.user_name}
                  <span className="chat-message-time">
                    {new Date(m.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <div className="chat-bubble-body">{m.content}</div>
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        <form className="chat-input-row" onSubmit={send}>
          <input
            placeholder={`Mensagem em #${CHANNEL}`}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button className="btn" type="submit">Enviar</button>
        </form>
      </div>
    </div>
  );
}
