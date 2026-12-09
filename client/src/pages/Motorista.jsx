import { useState, useEffect, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import api from '../services/api';

// App do motorista — página web responsiva (Passo 7).
//
// Não existe app mobile no repositório: esta página é a entrega deste
// passo; o app nativo fica para depois. Ela mostra a rota do motorista
// logado (vínculo oms_motoristas.usuario_id), montada por pedido pronto,
// com a última atualização:
// - mapa: embed do OpenStreetMap (iframe, sem chave) com as paradas que
//   têm coordenadas + link da rota completa no Google Maps (sem chave);
// - rota ordenada por pedido pronto, com navegação por parada;
// - avanço da entrega na state machine (SEPARADO → CARREGADO → EM_ROTA
//   → ENTREGUE) e cancelamento com motivo.
// Tempo real: escuta os eventos `oms:*` do WebSocket (sala
// company:{id}:oms — ver server/index.js) com polling de 30 s como
// fallback até a sala existir no servidor.

const ROTULOS_ENTREGA = {
  AGENDADO: 'Agendado',
  SEPARADO: 'Separado',
  CARREGADO: 'Carregado',
  EM_ROTA: 'Em rota',
  ENTREGUE: 'Entregue',
  CANCELADO: 'Cancelado',
};

// Próximo passo da expedição que o motorista pode fazer na parada.
const PROXIMO_PASSO = {
  SEPARADO: { status: 'CARREGADO', rotulo: 'Carregar' },
  CARREGADO: { status: 'EM_ROTA', rotulo: 'Sair para entrega' },
  EM_ROTA: { status: 'ENTREGUE', rotulo: 'Confirmar entrega' },
};

function formatarData(valor) {
  if (!valor) return '';
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return String(valor);
  return data.toLocaleDateString('pt-BR');
}

export default function Motorista() {
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [rota, setRota] = useState(null);
  const [motorista, setMotorista] = useState(null);
  const [planejadas, setPlanejadas] = useState([]);
  const [mensagem, setMensagem] = useState('');
  const [ultimaAtualizacao, setUltimaAtualizacao] = useState(null);
  const [tempoReal, setTempoReal] = useState(false);
  const [agindoEm, setAgindoEm] = useState(null);
  const socketRef = useRef(null);

  const carregar = useCallback(async () => {
    try {
      const { data } = await api.get('/oms/motorista/minha-rota');
      setRota(data.rota || null);
      setMotorista(data.motorista || null);
      setPlanejadas(Array.isArray(data.planejadas) ? data.planejadas : []);
      setMensagem(data.mensagem || '');
      setUltimaAtualizacao(new Date());
      setErro('');
    } catch (err) {
      setErro(
        (err.response && err.response.data && err.response.data.error) ||
          'Não foi possível carregar sua rota.',
      );
    } finally {
      setCarregando(false);
    }
  }, []);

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
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [carregar]);

  async function avancarEntrega(parada, proximo) {
    if (!rota) return;
    setAgindoEm(parada.id);
    try {
      await api.post(
        `/oms/rotas/${rota.id}/paradas/${parada.id}/entrega`,
        { status: proximo.status },
      );
      await carregar();
    } catch (err) {
      alert(
        (err.response && err.response.data && err.response.data.error) ||
          'Não foi possível atualizar a entrega.',
      );
    } finally {
      setAgindoEm(null);
    }
  }

  async function cancelarEntrega(parada) {
    if (!rota) return;
    const motivo = window.prompt(
      'Motivo da entrega não realizada (cliente ausente, endereço errado...):',
    );
    if (!motivo || !motivo.trim()) return;
    setAgindoEm(parada.id);
    try {
      await api.post(
        `/oms/rotas/${rota.id}/paradas/${parada.id}/entrega`,
        { status: 'CANCELADO', observacao: motivo.trim() },
      );
      await carregar();
    } catch (err) {
      alert(
        (err.response && err.response.data && err.response.data.error) ||
          'Não foi possível cancelar a entrega.',
      );
    } finally {
      setAgindoEm(null);
    }
  }

  const paradas = (rota && Array.isArray(rota.paradas) ? rota.paradas : [])
    .slice()
    .sort((a, b) => Number(a.posicao || 0) - Number(b.posicao || 0));
  const concluidas = paradas.filter((p) =>
    ['ENTREGUE', 'CANCELADO'].includes(String(p.status_entrega || '').toUpperCase()),
  ).length;

  return (
    <div style={{ padding: '16px', maxWidth: '860px', margin: '0 auto' }}>
      <h1 style={{ fontSize: '20px', margin: '0 0 4px 0' }}>Minha rota</h1>
      <p style={{ fontSize: '13px', opacity: 0.7, margin: '0 0 16px 0' }}>
        {motorista ? `Motorista: ${motorista.nome}` : 'Rota de entrega'}
        {tempoReal ? ' • Atualização em tempo real ativa.' : ' • Atualização a cada 30 s.'}
        {ultimaAtualizacao &&
          ` Última atualização: ${ultimaAtualizacao.toLocaleTimeString('pt-BR')}.`}
      </p>

      {carregando && <p>Carregando sua rota...</p>}
      {erro && <p style={{ color: 'var(--k-danger-soft-ink)' }}>{erro}</p>}

      {!carregando && !erro && !rota && (
        <div
          style={{
            background: 'var(--k-panel-low)',
            border: '1px solid var(--k-line)',
            borderRadius: '12px',
            padding: '16px',
          }}
        >
          <p style={{ margin: '0 0 8px 0' }}>{mensagem || 'Sem rota ativa no momento.'}</p>
          {planejadas.length > 0 && (
            <>
              <p style={{ fontSize: '13px', opacity: 0.7 }}>Rotas planejadas para você:</p>
              <ul style={{ fontSize: '13px', paddingLeft: '18px' }}>
                {planejadas.map((planejada) => (
                  <li key={planejada.id}>
                    {planejada.nome || `Rota #${planejada.id}`} —{' '}
                    {formatarData(planejada.data_rota)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {!carregando && !erro && rota && (
        <>
          <div
            style={{
              background: 'var(--k-panel-low)',
              border: '1px solid var(--k-line)',
              borderRadius: '12px',
              padding: '16px',
              marginBottom: '16px',
            }}
          >
            <div style={{ fontSize: '16px', fontWeight: '600' }}>
              {rota.nome || `Rota #${rota.id}`} — {formatarData(rota.data_rota)}
            </div>
            <div style={{ fontSize: '13px', opacity: 0.8, marginTop: '4px' }}>
              {rota.veiculo ? `Veículo: ${rota.veiculo.placa}${rota.veiculo.modelo ? ` (${rota.veiculo.modelo})` : ''} • ` : ''}
              Status: {rota.status} • {concluidas}/{paradas.length} paradas concluídas
            </div>
            {rota.rota_google_maps_url && (
              <a
                href={rota.rota_google_maps_url}
                target="_blank"
                rel="noreferrer"
                style={{
                  display: 'inline-block',
                  marginTop: '10px',
                  padding: '8px 14px',
                  borderRadius: '8px',
                  background: 'var(--k-accent-soft)',
                  color: 'var(--k-accent-soft-ink)',
                  textDecoration: 'none',
                  fontSize: '13px',
                  fontWeight: '600',
                }}
              >
                Abrir rota completa no Google Maps
              </a>
            )}
          </div>

          {rota.mapa_osm_embed_url && (
            <iframe
              title="Mapa da rota (OpenStreetMap)"
              src={rota.mapa_osm_embed_url}
              style={{
                width: '100%',
                height: '320px',
                border: '1px solid var(--k-line)',
                borderRadius: '12px',
                marginBottom: '16px',
              }}
            />
          )}
          <p style={{ fontSize: '12px', opacity: 0.6, margin: '0 0 16px 0' }}>
            Mapa: OpenStreetMap. As paradas sem coordenadas aparecem só na
            lista abaixo — use o botão Navegar de cada parada.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {paradas.map((parada) => {
              const status = String(parada.status_entrega || 'AGENDADO').toUpperCase();
              const proximo = PROXIMO_PASSO[status];
              const encerrada = ['ENTREGUE', 'CANCELADO'].includes(status);
              return (
                <div
                  key={parada.id}
                  style={{
                    background: 'var(--k-panel-low)',
                    border: status === 'EM_ROTA'
                      ? '1px solid var(--k-accent-soft)'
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
                    }}
                  >
                    {parada.posicao}
                  </span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: '600', fontSize: '14px' }}>
                      Pedido #{parada.pedido_id}
                    </div>
                    <div style={{ fontSize: '12px', opacity: 0.8, marginTop: '4px' }}>
                      {parada.endereco || 'Endereço a confirmar com o cliente'}
                      {parada.data_entrega_prevista
                        ? ` • Entrega: ${formatarData(parada.data_entrega_prevista)}`
                        : ''}
                    </div>
                    {parada.observacao && (
                      <div style={{ fontSize: '12px', marginTop: '4px', opacity: 0.8 }}>
                        Obs.: {parada.observacao}
                      </div>
                    )}
                    <div
                      style={{
                        display: 'flex',
                        gap: '8px',
                        alignItems: 'center',
                        marginTop: '8px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: '12px',
                          fontSize: '11px',
                          fontWeight: '600',
                          background:
                            status === 'ENTREGUE'
                              ? 'var(--k-success)'
                              : status === 'CANCELADO'
                                ? 'var(--k-danger-soft)'
                                : 'var(--k-accent-soft)',
                          color:
                            status === 'ENTREGUE'
                              ? '#fff'
                              : status === 'CANCELADO'
                                ? 'var(--k-danger-soft-ink)'
                                : 'var(--k-accent-soft-ink)',
                        }}
                      >
                        {ROTULOS_ENTREGA[status] || status}
                      </span>
                      {parada.navegacao_url && (
                        <a
                          href={parada.navegacao_url}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            fontSize: '12px',
                            fontWeight: '600',
                            color: 'var(--k-accent-soft-ink)',
                          }}
                        >
                          Navegar
                        </a>
                      )}
                      {parada.osm_url && (
                        <a
                          href={parada.osm_url}
                          target="_blank"
                          rel="noreferrer"
                          style={{ fontSize: '12px', opacity: 0.8 }}
                        >
                          Ver no mapa
                        </a>
                      )}
                    </div>
                    {!encerrada && (
                      <div
                        style={{
                          display: 'flex',
                          gap: '8px',
                          marginTop: '10px',
                          flexWrap: 'wrap',
                        }}
                      >
                        {proximo ? (
                          <button
                            type="button"
                            disabled={agindoEm === parada.id}
                            onClick={() => avancarEntrega(parada, proximo)}
                            style={{
                              padding: '8px 14px',
                              borderRadius: '8px',
                              border: 'none',
                              background: 'var(--k-success)',
                              color: '#fff',
                              cursor: 'pointer',
                              fontSize: '13px',
                              fontWeight: '600',
                            }}
                          >
                            {proximo.rotulo}
                          </button>
                        ) : (
                          <span style={{ fontSize: '12px', opacity: 0.6 }}>
                            Aguardando separação da carga.
                          </span>
                        )}
                        {status === 'EM_ROTA' && (
                          <button
                            type="button"
                            disabled={agindoEm === parada.id}
                            onClick={() => cancelarEntrega(parada)}
                            style={{
                              padding: '8px 14px',
                              borderRadius: '8px',
                              border: '1px solid var(--k-line-strong)',
                              background: 'transparent',
                              color: 'inherit',
                              cursor: 'pointer',
                              fontSize: '13px',
                            }}
                          >
                            Não entregue
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {paradas.length === 0 && (
              <p style={{ opacity: 0.7 }}>Esta rota não tem paradas.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
