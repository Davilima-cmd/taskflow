import { useState, useEffect, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import api from '../services/api';

// Tela da cozinha (Passo 7 — app/tela da cozinha).
//
// Reaproveita o kanban sem copiar o ruído de operação: a API
// GET /oms/cozinha devolve só produção (título, cliente, sabor, tamanho,
// quantidade, prioridade, prazo, coluna, pronto para entrega) — valores e
// status de pagamento nunca chegam nesta tela, por construção no backend.
//
// - Ordenação: prioridade (alta primeiro) → prazo de entrega → id.
// - Filtro: por prioridade, por texto e só os prontos para entrega.
// - Prazo: destaque de "ATRASADO" quando o prazo já passou.
// - Tempo real: escuta os eventos `oms:*` do WebSocket (sala
//   company:{id}:oms — ver server/index.js) com polling de 30 s como
//   fallback até a sala existir no servidor.

const PRIORIDADES = [
  { valor: '', rotulo: 'Todas as prioridades' },
  { valor: 'high', rotulo: 'Alta' },
  { valor: 'normal', rotulo: 'Normal' },
  { valor: 'low', rotulo: 'Baixa' },
];

function formatarPrazo(dueDate) {
  if (!dueDate) return 'Sem prazo';
  const data = new Date(dueDate);
  if (Number.isNaN(data.getTime())) return String(dueDate);
  return data.toLocaleDateString('pt-BR');
}

export default function Cozinha() {
  const [itens, setItens] = useState([]);
  const [total, setTotal] = useState(0);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [prioridade, setPrioridade] = useState('');
  const [busca, setBusca] = useState('');
  const [somenteProntos, setSomenteProntos] = useState(false);
  const [ultimaAtualizacao, setUltimaAtualizacao] = useState(null);
  const [tempoReal, setTempoReal] = useState(false);
  const socketRef = useRef(null);

  const carregar = useCallback(async () => {
    try {
      const params = {};
      if (prioridade) params.prioridade = prioridade;
      if (busca.trim()) params.busca = busca.trim();
      if (somenteProntos) params.somente_prontos = '1';
      const { data } = await api.get('/oms/cozinha', { params });
      setItens(Array.isArray(data.itens) ? data.itens : []);
      setTotal(Number(data.total || 0));
      setUltimaAtualizacao(new Date());
      setErro('');
    } catch (err) {
      setErro(
        (err.response && err.response.data && err.response.data.error) ||
          'Não foi possível carregar a fila da cozinha.',
      );
    } finally {
      setCarregando(false);
    }
  }, [prioridade, busca, somenteProntos]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useEffect(() => {
    const intervalo = setInterval(carregar, 30000);
    return () => clearInterval(intervalo);
  }, [carregar]);

  useEffect(() => {
    const token = localStorage.getItem('@Redelicias:token')?.replace(/^"(.*)"$/, '$1') || '';
    const socket = io('/', {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      auth: { token },
      query: { token },
    });
    socketRef.current = socket;
    socket.emit('oms:join');
    socket.on('connect', () => setTempoReal(true));
    socket.on('disconnect', () => setTempoReal(false));
    socket.on('oms:entrega_atualizada', carregar);
    socket.on('oms:rota_criada', carregar);
    socket.on('oms:separacao_concluida', carregar);
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [carregar]);

  const paraFazer = itens.filter((item) => !item.pronto_para_entrega);
  const prontos = itens.filter((item) => item.pronto_para_entrega);

  function renderCard(item, posicao) {
    return (
      <div
        key={item.id}
        style={{
          background: 'var(--k-panel-low)',
          border: item.atrasado
            ? '1px solid var(--k-danger-soft)'
            : '1px solid var(--k-line)',
          borderRadius: '8px',
          padding: '12px',
          display: 'flex',
          gap: '12px',
          alignItems: 'flex-start',
        }}
      >
        <span
          style={{
            fontSize: '20px',
            fontWeight: 'bold',
            minWidth: '34px',
            textAlign: 'center',
            color: item.priority === 'high' ? 'var(--k-danger-soft-ink)' : 'inherit',
          }}
        >
          #{posicao}
        </span>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: '600', fontSize: '14px' }}>{item.titulo}</div>
          <div style={{ fontSize: '12px', opacity: 0.8, marginTop: '4px' }}>
            {item.cliente || 'Cliente não informado'}
            {item.sabor ? ` • ${item.sabor}` : ''}
            {item.tamanho ? ` • ${item.tamanho}` : ''}
            {` • ${item.quantidade} un.`}
            {item.itens_count > 1 ? ` (${item.itens_count} itens)` : ''}
          </div>
          <div
            style={{
              display: 'flex',
              gap: '8px',
              alignItems: 'center',
              fontSize: '12px',
              marginTop: '8px',
              flexWrap: 'wrap',
            }}
          >
            <span
              className={`priority-pill priority-${item.priority || 'normal'}`}
              style={{
                padding: '2px 6px',
                borderRadius: '4px',
                fontSize: '10px',
                textTransform: 'uppercase',
                fontWeight: 'bold',
                background:
                  item.priority === 'high'
                    ? 'var(--k-danger-soft)'
                    : 'var(--k-accent-soft)',
                color:
                  item.priority === 'high'
                    ? 'var(--k-danger-soft-ink)'
                    : 'var(--k-accent-soft-ink)',
              }}
            >
              {item.priority || 'normal'}
            </span>
            <span style={{ fontWeight: item.atrasado ? '700' : '400' }}>
              Entrega: {formatarPrazo(item.due_date)}
            </span>
            {item.atrasado && (
              <span
                style={{
                  background: 'var(--k-danger-soft)',
                  color: 'var(--k-danger-soft-ink)',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  fontSize: '10px',
                  fontWeight: 'bold',
                }}
              >
                ATRASADO
              </span>
            )}
            {item.coluna && (
              <span style={{ opacity: 0.6 }}>{item.coluna}</span>
            )}
          </div>
        </div>
        {item.pronto_para_entrega && (
          <span
            style={{
              background: 'var(--k-success)',
              color: '#fff',
              padding: '2px 8px',
              borderRadius: '12px',
              fontSize: '11px',
              fontWeight: '600',
              whiteSpace: 'nowrap',
            }}
          >
            Pronto p/ entrega
          </span>
        )}
      </div>
    );
  }

  return (
    <div style={{ padding: '16px', maxWidth: '860px', margin: '0 auto' }}>
      <h1 style={{ fontSize: '20px', margin: '0 0 4px 0' }}>Cozinha</h1>
      <p style={{ fontSize: '13px', opacity: 0.7, margin: '0 0 16px 0' }}>
        O que fazer, em que ordem de prioridade, e o que vai ser entregue.
        {tempoReal ? ' Atualização em tempo real ativa.' : ' Atualização a cada 30 s.'}
        {ultimaAtualizacao &&
          ` Última atualização: ${ultimaAtualizacao.toLocaleTimeString('pt-BR')}.`}
      </p>

      <div
        style={{
          display: 'flex',
          gap: '8px',
          flexWrap: 'wrap',
          marginBottom: '16px',
        }}
      >
        <select
          value={prioridade}
          onChange={(e) => setPrioridade(e.target.value)}
          aria-label="Filtrar por prioridade"
          style={{
            padding: '8px',
            borderRadius: '8px',
            border: '1px solid var(--k-line)',
            background: 'var(--k-panel-low)',
            color: 'inherit',
          }}
        >
          {PRIORIDADES.map((opcao) => (
            <option key={opcao.valor} value={opcao.valor}>
              {opcao.rotulo}
            </option>
          ))}
        </select>
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por pedido ou cliente"
          aria-label="Buscar por pedido ou cliente"
          style={{
            padding: '8px',
            borderRadius: '8px',
            border: '1px solid var(--k-line)',
            background: 'var(--k-panel-low)',
            color: 'inherit',
            flex: '1 1 200px',
          }}
        />
        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
          <input
            type="checkbox"
            checked={somenteProntos}
            onChange={(e) => setSomenteProntos(e.target.checked)}
          />
          Só prontos p/ entrega
        </label>
        <button
          type="button"
          onClick={carregar}
          style={{
            padding: '8px 14px',
            borderRadius: '8px',
            border: '1px solid var(--k-line-strong)',
            background: 'transparent',
            color: 'inherit',
            cursor: 'pointer',
          }}
        >
          Atualizar
        </button>
      </div>

      {carregando && <p>Carregando fila da cozinha...</p>}
      {erro && <p style={{ color: 'var(--k-danger-soft-ink)' }}>{erro}</p>}

      {!carregando && !erro && total === 0 && (
        <p style={{ opacity: 0.7 }}>Nenhum pedido na fila com esses filtros.</p>
      )}

      {!carregando && !erro && total > 0 && (
        <>
          <h2 style={{ fontSize: '15px', margin: '16px 0 8px 0' }}>
            Para fazer ({paraFazer.length})
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {paraFazer.map((item, indice) => renderCard(item, indice + 1))}
            {paraFazer.length === 0 && (
              <p style={{ opacity: 0.6, fontSize: '13px' }}>
                Nada para fazer — tudo pronto para entrega.
              </p>
            )}
          </div>

          <h2 style={{ fontSize: '15px', margin: '24px 0 8px 0' }}>
            Pronto para entrega ({prontos.length})
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {prontos.map((item, indice) => renderCard(item, indice + 1))}
            {prontos.length === 0 && (
              <p style={{ opacity: 0.6, fontSize: '13px' }}>
                Nenhum pedido com doc. de saída emitido.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
