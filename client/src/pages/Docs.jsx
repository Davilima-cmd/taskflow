import { useEffect, useRef, useState } from 'react';

export default function Docs() {
  const [docs, setDocs] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [saved, setSaved] = useState(true);
  const saveTimer = useRef(null);

  async function loadList() {
    const r = await fetch('/api/docs', { credentials: 'include' });
    const data = await r.json();
    setDocs(data);
    if (!activeId && data.length > 0) openDoc(data[0].id);
  }

  useEffect(() => { loadList(); }, []);

  async function openDoc(id) {
    const r = await fetch(`/api/docs/${id}`, { credentials: 'include' });
    const doc = await r.json();
    setActiveId(id);
    setTitle(doc.title);
    setContent(doc.content);
    setSaved(true);
  }

  async function createDoc() {
    const r = await fetch('/api/docs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ title: 'Novo documento' }),
    });
    const data = await r.json();
    await loadList();
    openDoc(data.id);
  }

  async function deleteDoc(id) {
    await fetch(`/api/docs/${id}`, { method: 'DELETE', credentials: 'include' });
    setActiveId(null);
    setTitle('');
    setContent('');
    loadList();
  }

  function scheduleSave(nextTitle, nextContent) {
    setSaved(false);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      await fetch(`/api/docs/${activeId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ title: nextTitle, content: nextContent }),
      });
      setSaved(true);
      loadList();
    }, 600);
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Docs</h1>
          <p className="page-subtitle">Anotações e documentos do time.</p>
        </div>
        <button className="btn" onClick={createDoc}>+ Novo documento</button>
      </div>

      <div className="docs-layout">
        <div className="docs-sidebar">
          {docs.map((d) => (
            <div
              key={d.id}
              className={'doc-list-item' + (d.id === activeId ? ' active' : '')}
              onClick={() => openDoc(d.id)}
            >
              <span>{d.title || 'Sem título'}</span>
            </div>
          ))}
          {docs.length === 0 && <div className="empty-state">Nenhum doc ainda.</div>}
        </div>

        <div className="doc-editor">
          {activeId ? (
            <>
              <input
                className="doc-title-input"
                value={title}
                onChange={(e) => { setTitle(e.target.value); scheduleSave(e.target.value, content); }}
              />
              <textarea
                className="doc-content-area"
                value={content}
                placeholder="Comece a escrever..."
                onChange={(e) => { setContent(e.target.value); scheduleSave(title, e.target.value); }}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="save-indicator">{saved ? 'Salvo' : 'Salvando...'}</span>
                <button className="btn-ghost btn" style={{ color: '#b3261e' }} onClick={() => deleteDoc(activeId)}>
                  Excluir documento
                </button>
              </div>
            </>
          ) : (
            <div className="empty-state">Selecione ou crie um documento.</div>
          )}
        </div>
      </div>
    </div>
  );
}
