import { useEffect, useRef, useState, useCallback } from 'react';

export default function Docs() {
  const [docs, setDocs] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [saved, setSaved] = useState(true);
  const [searchFilter, setSearchFilter] = useState('');
  const saveTimer = useRef(null);

  // Carrega a lista inicial de documentos
  const loadList = useCallback(async (autoOpenFirst = false) => {
    try {
      const r = await fetch('/api/docs', { credentials: 'include' });
      const data = await r.json();
      const list = Array.isArray(data) ? data : [];
      setDocs(list);

      if (autoOpenFirst && list.length > 0) {
        openDoc(list[0].id);
      }
    } catch (err) {
      console.error('Erro ao carregar documentos:', err);
      setDocs([]);
    }
  }, []);

  useEffect(() => {
    loadList(true);
    return () => clearTimeout(saveTimer.current);
  }, [loadList]);

  // Abre um documento específico
  async function openDoc(id) {
    try {
      const r = await fetch(`/api/docs/${id}`, { credentials: 'include' });
      const doc = await r.json();
      setActiveId(id);
      setTitle(doc.title || '');
      setContent(doc.content || '');
      setSaved(true);
    } catch (err) {
      console.error('Erro ao abrir documento:', err);
    }
  }

  // Cria um novo documento
  async function createDoc() {
    try {
      const r = await fetch('/api/docs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ title: 'Novo documento', content: '' }),
      });
      const data = await r.json();
      await loadList();
      if (data.id) openDoc(data.id);
    } catch (err) {
      console.error('Erro ao criar documento:', err);
    }
  }

  // Exclui o documento ativo
  async function deleteDoc(id) {
    if (!window.confirm('Tem certeza de que deseja excluir este documento?')) return;
    try {
      await fetch(`/api/docs/${id}`, { method: 'DELETE', credentials: 'include' });
      setActiveId(null);
      setTitle('');
      setContent('');
      loadList();
    } catch (err) {
      console.error('Erro ao excluir documento:', err);
    }
  }

  // Agenda o auto-save com debounce de 600ms
  function scheduleSave(nextTitle, nextContent) {
    setSaved(false);
    clearTimeout(saveTimer.current);

    // Atualiza o título na lista lateral imediatamente para UX fluida
    setDocs((prevDocs) =>
      prevDocs.map((doc) =>
        doc.id === activeId ? { ...doc, title: nextTitle || 'Sem título' } : doc
      )
    );

    saveTimer.current = setTimeout(async () => {
      try {
        await fetch(`/api/docs/${activeId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ title: nextTitle, content: nextContent }),
        });
        setSaved(true);
      } catch (err) {
        console.error('Erro ao salvar documento:', err);
      }
    }, 600);
  }

  const filteredDocs = docs.filter((d) =>
    (d.title || 'Sem título').toLowerCase().includes(searchFilter.toLowerCase())
  );

  return (
    <div style={{ padding: '8px 4px', color: 'var(--ink)' }}>
      {/* Cabeçalho */}
      <div className="page-header">
        <div>
          <h1 className="page-title">📄 Documentos e Procedimentos</h1>
          <p className="page-subtitle">Anotações, receitas e documentação do time Red'elicias</p>
        </div>
        <button className="btn" onClick={createDoc}>
          + Novo Documento
        </button>
      </div>

      {/* Painel de Documentos */}
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: '280px 1fr', 
        gap: '20px', 
        height: 'calc(100vh - 190px)',
        minHeight: '500px'
      }}>
        
        {/* Sidebar com Lista de Documentos */}
        <div className="card" style={{ 
          display: 'flex', 
          flexDirection: 'column', 
          padding: '16px',
          overflow: 'hidden'
        }}>
          {/* Busca na Sidebar */}
          <div style={{ marginBottom: '12px' }}>
            <input 
              type="text"
              placeholder="🔍 Buscar documento..."
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px',
                fontSize: '12.5px',
                background: 'rgba(0, 0, 0, 0.2)',
                border: '1px solid var(--glass-border)',
                borderRadius: 'var(--radius)',
                color: 'var(--ink)',
                outline: 'none'
              }}
            />
          </div>

          {/* Lista de Docs */}
          <div style={{ 
            flex: 1, 
            overflowY: 'auto', 
            display: 'flex', 
            flexDirection: 'column', 
            gap: '6px',
            paddingRight: '4px'
          }}>
            {filteredDocs.length === 0 ? (
              <div style={{ padding: '20px 10px', textAlign: 'center', color: 'var(--ink-soft)', fontSize: '13px' }}>
                Nenhum documento encontrado.
              </div>
            ) : (
              filteredDocs.map((d) => {
                const isActive = d.id === activeId;
                return (
                  <div
                    key={d.id}
                    onClick={() => openDoc(d.id)}
                    style={{
                      padding: '10px 14px',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      fontSize: '13.5px',
                      fontWeight: isActive ? 600 : 400,
                      color: isActive ? 'var(--ink)' : 'var(--ink-soft)',
                      background: isActive ? 'rgba(225, 29, 72, 0.2)' : 'rgba(255, 255, 255, 0.03)',
                      border: `1px solid ${isActive ? 'rgba(225, 29, 72, 0.4)' : 'transparent'}`,
                      transition: 'all 0.2s ease',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                  >
                    📝 {d.title || 'Sem título'}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Editor de Texto do Documento */}
        <div className="card" style={{ 
          display: 'flex', 
          flexDirection: 'column', 
          padding: '24px',
          overflow: 'hidden'
        }}>
          {activeId ? (
            <>
              {/* Título do Documento */}
              <input
                type="text"
                value={title}
                placeholder="Título do Documento..."
                onChange={(e) => { 
                  setTitle(e.target.value); 
                  scheduleSave(e.target.value, content); 
                }}
                style={{
                  fontSize: '22px',
                  fontWeight: 700,
                  color: 'var(--ink)',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: '1px solid var(--glass-border)',
                  paddingBottom: '12px',
                  marginBottom: '16px',
                  outline: 'none',
                  width: '100%'
                }}
              />

              {/* Área de Conteúdo */}
              <textarea
                value={content}
                placeholder="Comece a escrever seu procedimento ou anotação aqui..."
                onChange={(e) => { 
                  setContent(e.target.value); 
                  scheduleSave(title, e.target.value); 
                }}
                style={{
                  flex: 1,
                  width: '100%',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--ink)',
                  fontSize: '14.5px',
                  lineHeight: '1.6',
                  resize: 'none',
                  outline: 'none',
                  fontFamily: 'inherit'
                }}
              />

              {/* Rodapé do Editor */}
              <div style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'center',
                paddingTop: '16px',
                borderTop: '1px solid var(--glass-border)',
                marginTop: '12px'
              }}>
                <span style={{ 
                  fontSize: '12px', 
                  color: saved ? '#34d399' : '#fbbf24',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}>
                  {saved ? '🟢 Salvo automaticamente' : '🟡 Salvando alterações...'}
                </span>

                <button 
                  type="button"
                  onClick={() => deleteDoc(activeId)}
                  style={{
                    padding: '6px 14px',
                    fontSize: '12px',
                    borderRadius: 'var(--radius)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    background: 'rgba(239, 68, 68, 0.15)',
                    color: '#fca5a5',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease'
                  }}
                >
                  🗑️ Excluir Documento
                </button>
              </div>
            </>
          ) : (
            <div style={{ 
              margin: 'auto', 
              textAlign: 'center', 
              color: 'var(--ink-soft)', 
              fontSize: '14px' 
            }}>
              👈 Selecione um documento na lista ao lado ou crie um novo para começar.
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
