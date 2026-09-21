import { useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext.jsx';
import api from '../services/api';

const CHANNEL = 'geral';
let socket;

export default function Chat() {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [filePreview, setFilePreview] = useState(null);
  const bottomRef = useRef(null);
  const fileInputRef = useRef(null);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadHistory() {
      try {
        // Usa a instância autenticada (JWT via Authorization) em vez de fetch sem token
        const { data } = await api.get(`/chat/${CHANNEL}/history`);
        if (!cancelled) setMessages(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!cancelled) setMessages([]);
      }
    }
    loadHistory();

    // Inicializa a conexão via WebSockets com JWT (handshake auth) — antes quebrava por falta de auth
    const token = localStorage.getItem('@Redelicias:token')?.replace(/^"(.*)"$/, '$1') || '';
    socket = io('/', {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      auth: { token },
      query: { token },
    });

    socket.emit('join', CHANNEL);

    // Escuta novas mensagens
    socket.on('chat:message', (msg) => {
      setMessages((prev) => [...prev, msg]);
    });

    // Escuta mensagens deletadas
    socket.on('chat:deleted', ({ id }) => {
      setMessages((prev) => prev.filter((m) => m.id !== id));
    });

    return () => {
      cancelled = true;
      if (socket) socket.disconnect();
    };
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, filePreview, scrollToBottom]);

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      alert('O arquivo deve ter no máximo 5MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setSelectedFile({
        name: file.name,
        type: file.type,
        data: reader.result,
      });
      setFilePreview(file.type.startsWith('image/') ? reader.result : null);
    };
    reader.readAsDataURL(file);
  };

  const removeSelectedFile = () => {
    setSelectedFile(null);
    setFilePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  function send(e) {
    e.preventDefault();
    if (!text.trim() && !selectedFile) return;

    socket.emit('chat:message', {
      channel: CHANNEL,
      content: text,
      file: selectedFile,
    });

    setText('');
    removeSelectedFile();
  }

  function deleteMessage(id) {
    if (!window.confirm('Deseja excluir esta mensagem?')) return;
    socket.emit('chat:delete', { id, channel: CHANNEL });
  }

  return (
    <div style={{ padding: '8px 4px', color: 'var(--ink)' }}>
      {/* Cabeçalho */}
      <div className="page-header">
        <div>
          <h1 className="page-title">💬 Chat da Equipe</h1>
          <p className="page-subtitle">Comunicação em tempo real em #{CHANNEL}</p>
        </div>
      </div>

      {/* Container Principal do Chat */}
      <div className="card" style={{ 
        height: 'calc(100vh - 200px)', 
        display: 'flex', 
        flexDirection: 'column',
        padding: 0,
        overflow: 'hidden'
      }}>
        
        {/* Lista de Mensagens */}
        <div style={{ 
          flex: 1, 
          overflowY: 'auto', 
          padding: '20px', 
          display: 'flex', 
          flexDirection: 'column', 
          gap: '14px',
          background: 'var(--k-panel-low)'
        }}>
          {messages.length === 0 && (
            <div style={{ margin: 'auto', color: 'var(--ink-soft)', fontSize: '13px' }}>
              Nenhuma mensagem por aqui. Mande um oi! 👋
            </div>
          )}

          {messages.map((m, index) => {
            const isMe = m.user_id === user?.id || m.user_name === user?.name;
            const fileData = m.file || m.attachment;
            const key = m.id || `${m.user_id}-${m.created_at}-${index}`;

            return (
              <div 
                key={key} 
                style={{
                  display: 'flex',
                  justifyContent: isMe ? 'flex-end' : 'flex-start',
                  alignItems: 'flex-end',
                  gap: '8px'
                }}
              >
                {!isMe && (
                  <div className="avatar" style={{ background: m.user_color || 'var(--accent)', width: '28px', height: '28px', fontSize: '11px', flexShrink: 0 }}>
                    {m.user_name?.[0]?.toUpperCase()}
                  </div>
                )}

                <div style={{
                  maxWidth: '70%',
                  padding: '10px 14px',
                  borderRadius: isMe ? '16px 16px 2px 16px' : '16px 16px 16px 2px',
                  background: isMe ? 'var(--k-accent)' : 'var(--k-line)',
                  border: `1px solid ${isMe ? 'var(--k-accent-hover)' : 'var(--glass-border)'}`,
                  backdropFilter: 'blur(10px)',
                  boxShadow: '0 4px 12px var(--k-panel-low)',
                  color: 'var(--ink)'
                }}>
                  {!isMe && (
                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--accent)', marginBottom: '4px' }}>
                      {m.user_name}
                    </div>
                  )}

                  {fileData && (
                    <div style={{ marginBottom: m.content ? '8px' : '0' }}>
                      {fileData.type?.startsWith('image/') || (typeof fileData === 'string' && fileData.startsWith('data:image')) ? (
                        <img 
                          src={fileData.data || fileData} 
                          alt="Anexo" 
                          style={{ maxWidth: '100%', maxHeight: '250px', borderRadius: '10px', objectFit: 'cover', cursor: 'pointer' }}
                          onClick={() => window.open(fileData.data || fileData, '_blank')}
                        />
                      ) : (
                        <a 
                          href={fileData.data} 
                          download={fileData.name || 'arquivo'}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '8px 12px',
                            background: 'var(--k-panel)',
                            borderRadius: '8px',
                            color: 'var(--ink)',
                            textDecoration: 'none',
                            fontSize: '12px',
                            border: '1px solid var(--glass-border)'
                          }}
                        >
                          📄 <span style={{ textDecoration: 'underline', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{fileData.name || 'Baixar Arquivo'}</span>
                        </a>
                      )}
                    </div>
                  )}

                  {m.content && (
                    <div style={{ fontSize: '13.5px', lineHeight: '1.4', wordBreak: 'break-word' }}>
                      {m.content}
                    </div>
                  )}

                  <div style={{ 
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginTop: '4px',
                    gap: '12px'
                  }}>
                    {isMe && m.id && (
                      <button
                        type="button"
                        onClick={() => deleteMessage(m.id)}
                        title="Excluir mensagem"
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#f43f5e',
                          cursor: 'pointer',
                          fontSize: '11px',
                          padding: 0,
                          opacity: 0.7
                        }}
                      >
                        🗑️
                      </button>
                    )}
                    <span style={{ 
                      fontSize: '10px', 
                      color: 'var(--ink-muted)', 
                      fontFamily: 'monospace',
                      marginLeft: 'auto'
                    }}>
                      {m.created_at ? new Date(m.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : 'Agora'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {/* Prévia de Anexo */}
        {selectedFile && (
          <div style={{ 
            padding: '10px 16px', 
            background: 'var(--k-panel)', 
            borderTop: '1px solid var(--glass-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {filePreview ? (
                <img src={filePreview} alt="Preview" style={{ width: '36px', height: '36px', borderRadius: '6px', objectFit: 'cover' }} />
              ) : (
                <span style={{ fontSize: '20px' }}>📄</span>
              )}
              <span style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>{selectedFile.name}</span>
            </div>
            <button 
              type="button"
              onClick={removeSelectedFile}
              style={{ background: 'none', border: 'none', color: '#f43f5e', cursor: 'pointer', fontSize: '16px' }}
            >
              ✕
            </button>
          </div>
        )}

        {/* Form de Envio */}
        <form 
          onSubmit={send} 
          style={{ 
            padding: '12px 16px', 
            background: 'var(--k-panel-low)', 
            borderTop: '1px solid var(--glass-border)',
            display: 'flex',
            gap: '10px',
            alignItems: 'center'
          }}
        >
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileChange} 
            style={{ display: 'none' }} 
          />
          
          <button 
            type="button" 
            onClick={() => fileInputRef.current?.click()}
            className="btn-ghost"
            style={{ padding: '8px 12px', fontSize: '16px' }}
            title="Anexar foto ou arquivo"
          >
            📎
          </button>

          <input
            type="text"
            placeholder={`Mensagem em #${CHANNEL}...`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            style={{
              flex: 1,
              background: 'var(--k-panel)',
              border: '1px solid var(--glass-border)',
              borderRadius: 'var(--radius)',
              padding: '10px 14px',
              color: 'var(--ink)',
              fontSize: '13.5px',
              outline: 'none'
            }}
          />

          <button className="btn" type="submit" style={{ padding: '10px 20px' }}>
            Enviar
          </button>
        </form>
      </div>
    </div>
  );
}
