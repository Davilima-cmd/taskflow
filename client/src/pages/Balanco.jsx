import { useEffect, useState } from 'react';
import api from '../services/api';

// Tela de Balanço de estoque — Passo 4 do plano (completar o Estoque).
// Fluxo: contagem → conferência → aplicação (movimento `inventario`,
// já com aprovação ADMIN+). Inclui também a seção de reprocessamento
// de saldos a partir dos movimentos (mesma página, fluxo separado).
//
// IMPORTANTE: esta página é nova; o coordenador precisa montar a rota
// em client/src/App.jsx:
//   import Balanco from './pages/Balanco';
//   <Route path="/balanco" element={<Balanco />} />
// (e, se quiser no menu, um item em client/src/components/Sidebar.jsx.)

const STATUS_LABEL = {
  EM_CONTAGEM: 'Em contagem',
  EM_CONFERENCIA: 'Em conferência',
  APLICANDO: 'Aplicando',
  APLICADO: 'Aplicado',
  CANCELADO: 'Cancelado',
};

const formatQty = (value) => Number(value ?? 0).toLocaleString('pt-BR');

const isEditableStatus = (status) => status === 'EM_CONTAGEM';

export default function Balanco() {
  const [balancos, setBalancos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');

  // Criação
  const [armazens, setArmazens] = useState([]);
  const [novoArmazem, setNovoArmazem] = useState('');
  const [novoObservacoes, setNovoObservacoes] = useState('');
  const [criando, setCriando] = useState(false);
  const [novoProdutoId, setNovoProdutoId] = useState('');
  const [novoProdutoQtd, setNovoProdutoQtd] = useState('');
  const [novosItens, setNovosItens] = useState([]);
  const [produtos, setProdutos] = useState([]);

  // Detalhe
  const [selecionadoId, setSelecionadoId] = useState(null);
  const [selecionado, setSelecionado] = useState(null);
  const [editandoQtd, setEditandoQtd] = useState({});

  // Reprocessamento
  const [reprocProduto, setReprocProduto] = useState('');
  const [reprocArmazem, setReprocArmazem] = useState('');
  const [reprocResult, setReprocResult] = useState(null);
  const [reprocLoading, setReprocLoading] = useState(false);

  async function carregar() {
    setLoading(true);
    setErro('');
    try {
      const [lista, listaArmazens, listaProdutos] = await Promise.all([
        api.get('/estoque/balancos'),
        api.get('/estoque/armazens'),
        api.get('/estoque/produtos'),
      ]);
      setBalancos(Array.isArray(lista) ? lista : []);
      setArmazens(Array.isArray(listaArmazens) ? listaArmazens : []);
      const prods = Array.isArray(listaProdutos)
        ? listaProdutos
        : Array.isArray(listaProdutos?.data)
          ? listaProdutos.data
          : [];
      setProdutos(prods);
    } catch (err) {
      setErro(err?.response?.data?.error || err?.message || 'Erro ao carregar balanços.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    carregar();
  }, []);

  async function abrirDetalhe(id) {
    setSelecionadoId(id);
    setMensagem('');
    setErro('');
    try {
      const data = await api.get(`/estoque/balancos/${id}`);
      setSelecionado(data);
      setEditandoQtd({});
    } catch (err) {
      setErro(err?.response?.data?.error || err?.message || 'Erro ao abrir balanço.');
    }
  }

  async function acao(id, acaoNome, confirmar) {
    if (confirmar && !window.confirm(confirmar)) return;
    setMensagem('');
    setErro('');
    try {
      const data = await api.post(`/estoque/balancos/${id}/${acaoNome}`);
      setSelecionado(data);
      setMensagem(
        acaoNome === 'aplicar'
          ? `Balanço aplicado: ${data.itens_aplicados ?? 0} item(ns) com diferença.`
          : acaoNome === 'conferir'
            ? 'Balanço conferido. Pronto para aplicar.'
            : 'Balanço cancelado.',
      );
      await carregar();
    } catch (err) {
      setErro(err?.response?.data?.error || err?.message || `Erro ao ${acaoNome} balanço.`);
    }
  }

  async function salvarContagem(item) {
    const qtd = editandoQtd[item.id];
    if (qtd === undefined || qtd === '') return;
    setErro('');
    try {
      const data = await api.put(
        `/estoque/balancos/${selecionado.id}/itens/${item.id}`,
        { quantidade_contada: Number(qtd) },
      );
      setSelecionado(data);
      setEditandoQtd((prev) => ({ ...prev, [item.id]: undefined }));
      await carregar();
    } catch (err) {
      setErro(err?.response?.data?.error || err?.message || 'Erro ao salvar contagem.');
    }
  }

  function adicionarItem() {
    if (!novoProdutoId) return;
    const qtd = Number(novoProdutoQtd);
    if (!Number.isFinite(qtd) || qtd < 0) {
      setErro('Quantidade contada inválida (use 0 ou mais).');
      return;
    }
    if (novosItens.some((i) => Number(i.produto_id) === Number(novoProdutoId))) {
      setErro('Produto já incluído no balanço.');
      return;
    }
    const produto = produtos.find((p) => Number(p.id) === Number(novoProdutoId));
    setNovosItens((prev) => [
      ...prev,
      {
        produto_id: Number(novoProdutoId),
        quantidade_contada: qtd,
        nome: produto?.name || produto?.nome || `#${novoProdutoId}`,
      },
    ]);
    setNovoProdutoId('');
    setNovoProdutoQtd('');
    setErro('');
  }

  async function criarBalanco() {
    if (!novoArmazem) {
      setErro('Escolha o depósito do balanço.');
      return;
    }
    if (novosItens.length === 0) {
      setErro('Inclua ao menos um item contado.');
      return;
    }
    setCriando(true);
    setMensagem('');
    setErro('');
    try {
      const data = await api.post('/estoque/balancos', {
        armazem_id: Number(novoArmazem),
        observacoes: novoObservacoes.trim() || undefined,
        itens: novosItens.map((i) => ({
          produto_id: i.produto_id,
          quantidade_contada: i.quantidade_contada,
        })),
      });
      setMensagem(`Balanço #${data.id} criado em contagem.`);
      setNovoArmazem('');
      setNovoObservacoes('');
      setNovosItens([]);
      await carregar();
      await abrirDetalhe(data.id);
    } catch (err) {
      setErro(err?.response?.data?.error || err?.message || 'Erro ao criar balanço.');
    } finally {
      setCriando(false);
    }
  }

  async function reprocessar() {
    setReprocLoading(true);
    setReprocResult(null);
    setMensagem('');
    setErro('');
    try {
      const data = await api.post('/estoque/reprocessar', {
        produto_id: reprocProduto ? Number(reprocProduto) : undefined,
        armazem_id: reprocArmazem ? Number(reprocArmazem) : undefined,
      });
      setReprocResult(data);
      setMensagem(
        `Reprocessamento concluído: ${data.saldos_corrigidos ?? 0} saldo(s) corrigido(s) ` +
          `de ${data.saldos_avaliados ?? 0} avaliado(s).`,
      );
    } catch (err) {
      setErro(err?.response?.data?.error || err?.message || 'Erro ao reprocessar estoque.');
    } finally {
      setReprocLoading(false);
    }
  }

  if (loading) return <div className="k-page"><p>Carregando balanços…</p></div>;

  return (
    <div className="k-page">
      <header className="k-page-head">
        <div>
          <h1 className="k-page-title">Balanço de estoque</h1>
          <p className="k-page-sub">Contagem → conferência → aplicação (movimento inventario).</p>
        </div>
      </header>

      {erro && <div className="k-alert k-alert-danger">{erro}</div>}
      {mensagem && <div className="k-alert k-alert-success">{mensagem}</div>}

      <section className="k-card" style={{ marginBottom: 16 }}>
        <h2 className="k-card-title">Novo balanço</h2>
        <div className="k-form-row">
          <label className="k-field">
            <span>Depósito</span>
            <select value={novoArmazem} onChange={(e) => setNovoArmazem(e.target.value)}>
              <option value="">Selecione…</option>
              {armazens.map((a) => (
                <option key={a.id} value={a.id}>{a.nome || a.name || `Depósito #${a.id}`}</option>
              ))}
            </select>
          </label>
          <label className="k-field">
            <span>Observações</span>
            <input
              type="text"
              value={novoObservacoes}
              onChange={(e) => setNovoObservacoes(e.target.value)}
              placeholder="Opcional"
            />
          </label>
        </div>

        <div className="k-form-row">
          <label className="k-field">
            <span>Produto</span>
            <select value={novoProdutoId} onChange={(e) => setNovoProdutoId(e.target.value)}>
              <option value="">Selecione…</option>
              {produtos.map((p) => (
                <option key={p.id} value={p.id}>{p.name || p.nome || `#${p.id}`}</option>
              ))}
            </select>
          </label>
          <label className="k-field">
            <span>Qtd. contada</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={novoProdutoQtd}
              onChange={(e) => setNovoProdutoQtd(e.target.value)}
              placeholder="0"
            />
          </label>
          <button type="button" className="k-btn k-btn-secondary" onClick={adicionarItem}>
            Adicionar item
          </button>
        </div>

        {novosItens.length > 0 && (
          <table className="k-table">
            <thead>
              <tr>
                <th>Produto</th>
                <th style={{ textAlign: 'right' }}>Qtd. contada</th>
                <th style={{ textAlign: 'right' }}>Ação</th>
              </tr>
            </thead>
            <tbody>
              {novosItens.map((item) => (
                <tr key={item.produto_id}>
                  <td>{item.nome}</td>
                  <td style={{ textAlign: 'right' }}>{formatQty(item.quantidade_contada)}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      type="button"
                      className="k-btn k-btn-ghost"
                      onClick={() => setNovosItens((prev) => prev.filter((i) => i.produto_id !== item.produto_id))}
                    >
                      Remover
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div style={{ marginTop: 12 }}>
          <button
            type="button"
            className="k-btn k-btn-primary"
            onClick={criarBalanco}
            disabled={criando}
          >
            {criando ? 'Criando…' : 'Criar balanço'}
          </button>
        </div>
      </section>

      <section className="k-card" style={{ marginBottom: 16 }}>
        <h2 className="k-card-title">Balanços</h2>
        {balancos.length === 0 ? (
          <p className="k-empty">Nenhum balanço ainda.</p>
        ) : (
          <table className="k-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Status</th>
                <th>Depósito</th>
                <th style={{ textAlign: 'right' }}>Itens</th>
                <th style={{ textAlign: 'right' }}>Com diferença</th>
                <th>Criado em</th>
                <th style={{ textAlign: 'right' }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {balancos.map((b) => (
                <tr key={b.id} className={selecionadoId === b.id ? 'is-selected' : ''}>
                  <td>#{b.id}</td>
                  <td><span className="k-pill">{STATUS_LABEL[b.status] || b.status}</span></td>
                  <td>{b.armazem_nome || b.armazem_id}</td>
                  <td style={{ textAlign: 'right' }}>{b.total_itens ?? 0}</td>
                  <td style={{ textAlign: 'right' }}>{b.itens_com_diferenca ?? 0}</td>
                  <td>{b.created_at ? new Date(b.created_at).toLocaleString('pt-BR') : '—'}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button type="button" className="k-btn k-btn-ghost" onClick={() => abrirDetalhe(b.id)}>
                      Abrir
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {selecionado && (
        <section className="k-card" style={{ marginBottom: 16 }}>
          <h2 className="k-card-title">
            Balanço #{selecionado.id} — {STATUS_LABEL[selecionado.status] || selecionado.status}
          </h2>
          {selecionado.observacoes && <p className="k-muted">{selecionado.observacoes}</p>}

          <table className="k-table">
            <thead>
              <tr>
                <th>Produto</th>
                <th style={{ textAlign: 'right' }}>Sistema</th>
                <th style={{ textAlign: 'right' }}>Contado</th>
                <th style={{ textAlign: 'right' }}>Diferença</th>
                <th style={{ textAlign: 'right' }}>Ação</th>
              </tr>
            </thead>
            <tbody>
              {(selecionado.itens || []).map((item) => (
                <tr key={item.id}>
                  <td>{item.product_name || item.product_id}</td>
                  <td style={{ textAlign: 'right' }}>{formatQty(item.quantidade_sistema)}</td>
                  <td style={{ textAlign: 'right' }}>
                    {isEditableStatus(selecionado.status) ? (
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={editandoQtd[item.id] ?? item.quantidade_contada}
                        onChange={(e) => setEditandoQtd((prev) => ({ ...prev, [item.id]: e.target.value }))}
                        style={{ width: 110, textAlign: 'right' }}
                      />
                    ) : (
                      formatQty(item.quantidade_contada)
                    )}
                  </td>
                  <td style={{ textAlign: 'right' }}>{formatQty(item.diferenca ?? 0)}</td>
                  <td style={{ textAlign: 'right' }}>
                    {isEditableStatus(selecionado.status) && (
                      <button type="button" className="k-btn k-btn-ghost" onClick={() => salvarContagem(item)}>
                        Salvar
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            {selecionado.status === 'EM_CONTAGEM' && (
              <>
                <button
                  type="button"
                  className="k-btn k-btn-primary"
                  onClick={() => acao(selecionado.id, 'conferir')}
                >
                  Conferir
                </button>
                <button
                  type="button"
                  className="k-btn k-btn-secondary"
                  onClick={() => acao(selecionado.id, 'cancelar', 'Cancelar este balanço? A contagem será descartada.')}
                >
                  Cancelar
                </button>
              </>
            )}
            {selecionado.status === 'EM_CONFERENCIA' && (
              <>
                <button
                  type="button"
                  className="k-btn k-btn-primary"
                  onClick={() => acao(selecionado.id, 'aplicar', 'Aplicar o balanço? As diferenças vão virar movimentos de inventário no estoque.')}
                >
                  Aplicar no estoque
                </button>
                <button
                  type="button"
                  className="k-btn k-btn-secondary"
                  onClick={() => acao(selecionado.id, 'cancelar', 'Cancelar este balanço? As diferenças não serão aplicadas.')}
                >
                  Cancelar
                </button>
              </>
            )}
          </div>

          {selecionado.ja_aplicado && (
            <p className="k-muted" style={{ marginTop: 8 }}>
              Este balanço já estava aplicado (segunda aplicação é ignorada).
            </p>
          )}
          {selecionado.itens_aplicados !== undefined && !selecionado.ja_aplicado && (
            <p className="k-muted" style={{ marginTop: 8 }}>
              Aplicados: {selecionado.itens_aplicados} · sem diferença: {selecionado.itens_sem_diferenca ?? 0} · já aplicados antes: {selecionado.itens_ja_aplicados ?? 0}
            </p>
          )}
        </section>
      )}

      <section className="k-card">
        <h2 className="k-card-title">Reprocessar estoque</h2>
        <p className="k-muted">
          Recalcula os saldos a partir dos movimentos. Deixe os filtros em branco para reprocessar tudo.
        </p>
        <div className="k-form-row">
          <label className="k-field">
            <span>Produto (opcional)</span>
            <select value={reprocProduto} onChange={(e) => setReprocProduto(e.target.value)}>
              <option value="">Todos</option>
              {produtos.map((p) => (
                <option key={p.id} value={p.id}>{p.name || p.nome || `#${p.id}`}</option>
              ))}
            </select>
          </label>
          <label className="k-field">
            <span>Depósito (opcional)</span>
            <select value={reprocArmazem} onChange={(e) => setReprocArmazem(e.target.value)}>
              <option value="">Todos</option>
              {armazens.map((a) => (
                <option key={a.id} value={a.id}>{a.nome || a.name || `Depósito #${a.id}`}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="k-btn k-btn-primary"
            onClick={reprocessar}
            disabled={reprocLoading}
          >
            {reprocLoading ? 'Reprocessando…' : 'Reprocessar'}
          </button>
        </div>

        {reprocResult && (
          <>
            <p className="k-muted" style={{ marginTop: 12 }}>
              Movimentos reprocessados: {reprocResult.movimentos_reprocessados ?? 0} ·
              ignorados: {reprocResult.movimentos_ignorados ?? 0} ·
              saldos avaliados: {reprocResult.saldos_avaliados ?? 0} ·
              corrigidos: {reprocResult.saldos_corrigidos ?? 0}
            </p>
            {(reprocResult.divergencias || []).length > 0 && (
              <table className="k-table">
                <thead>
                  <tr>
                    <th>Produto</th>
                    <th>Depósito</th>
                    <th style={{ textAlign: 'right' }}>Antes (físico)</th>
                    <th style={{ textAlign: 'right' }}>Antes (reservado)</th>
                    <th style={{ textAlign: 'right' }}>Depois (físico)</th>
                    <th style={{ textAlign: 'right' }}>Depois (reservado)</th>
                  </tr>
                </thead>
                <tbody>
                  {reprocResult.divergencias
                    .filter((d) => d.divergente)
                    .map((d) => (
                      <tr key={`${d.product_id}:${d.armazem_id}`}>
                        <td>{d.product_id}</td>
                        <td>{d.armazem_id}</td>
                        <td style={{ textAlign: 'right' }}>{formatQty(d.antes?.quantity)}</td>
                        <td style={{ textAlign: 'right' }}>{formatQty(d.antes?.reserved_quantity)}</td>
                        <td style={{ textAlign: 'right' }}>{formatQty(d.depois?.quantity)}</td>
                        <td style={{ textAlign: 'right' }}>{formatQty(d.depois?.reserved_quantity)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </section>
    </div>
  );
}
