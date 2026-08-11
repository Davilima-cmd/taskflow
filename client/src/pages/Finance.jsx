import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';

// Helper para formatação de moeda no padrão BRL (pt-BR)
const formatCurrency = (value) => {
  const amount = Number(value) || 0;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(amount);
};

export default function Finance() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetchFinanceData = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await axios.get('/api/finance/summary');
      setData(res.data);
    } catch (err) {
      console.error('Erro ao carregar painel financeiro:', err);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFinanceData();
  }, [fetchFinanceData]);

  if (loading) {
    return (
      <div style={{ padding: '32px', textAlign: 'center', color: 'var(--ink-soft)' }}>
        Carregando dados financeiros do Red'elicias...
      </div>
    );
  }

  // Garantia de valores padrão para evitar quebras se a API falhar
  const summary = data?.summary || {
    faturamento_total: 0,
    total_pago: 0,
    total_pendente: 0,
    total_pedidos: 0,
  };
  const paymentMethods = data?.paymentMethods || [];

  // Cálculo seguro do Ticket Médio
  const faturamento = Number(summary.faturamento_total) || 0;
  const pedidos = Number(summary.total_pedidos) || 0;
  const ticketMedio = pedidos > 0 ? faturamento / pedidos : 0;

  return (
    <div style={{ padding: '8px 4px', color: 'var(--ink)' }}>
      {/* Cabeçalho */}
      <div className="page-header">
        <div>
          <h1 className="page-title">💰 Painel Financeiro</h1>
          <p className="page-subtitle">Visão geral de faturamento, recebimentos e caixa do Red'elicias</p>
        </div>
        <button 
          type="button"
          onClick={fetchFinanceData}
          className="btn-ghost"
          style={{ padding: '8px 14px', fontSize: '13px' }}
        >
          🔄 Atualizar
        </button>
      </div>

      {error && (
        <div style={{
          marginBottom: '24px',
          padding: '14px 18px',
          background: 'rgba(245, 158, 11, 0.15)',
          border: '1px solid rgba(245, 158, 11, 0.35)',
          color: '#fbbf24',
          borderRadius: 'var(--radius)',
          fontSize: '13px'
        }}>
          ⚠️ Não foi possível carregar os dados financeiros em tempo real do servidor.
        </div>
      )}

      {/* Cards de Métricas Principais */}
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', 
        gap: '16px', 
        marginBottom: '28px' 
      }}>
        
        {/* Faturamento Total */}
        <div className="card" style={{ padding: '20px' }}>
          <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ink-soft)' }}>
            Faturamento Total
          </span>
          <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--accent)', marginTop: '6px' }}>
            {formatCurrency(summary.faturamento_total)}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--ink-muted)', marginTop: '4px' }}>
            {summary.total_pedidos || 0} pedidos no total
          </div>
        </div>

        {/* Total Recebido (Pago) */}
        <div className="card" style={{ 
          padding: '20px', 
          borderColor: 'rgba(16, 185, 129, 0.3)',
          background: 'radial-gradient(100% 100% at 0% 0%, rgba(16, 185, 129, 0.08) 0%, rgba(15, 23, 42, 0.4) 100%)'
        }}>
          <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#34d399' }}>
            Total Recebido (Pago)
          </span>
          <div style={{ fontSize: '26px', fontWeight: 800, color: '#34d399', marginTop: '6px' }}>
            {formatCurrency(summary.total_pago)}
          </div>
        </div>

        {/* A Receber (Pendente) */}
        <div className="card" style={{ 
          padding: '20px', 
          borderColor: 'rgba(245, 158, 11, 0.3)',
          background: 'radial-gradient(100% 100% at 0% 0%, rgba(245, 158, 11, 0.08) 0%, rgba(15, 23, 42, 0.4) 100%)'
        }}>
          <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#fbbf24' }}>
            A Receber (Pendente)
          </span>
          <div style={{ fontSize: '26px', fontWeight: 800, color: '#fbbf24', marginTop: '6px' }}>
            {formatCurrency(summary.total_pendente)}
          </div>
        </div>

        {/* Ticket Médio */}
        <div className="card" style={{ padding: '20px' }}>
          <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ink-soft)' }}>
            Ticket Médio
          </span>
          <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--ink)', marginTop: '6px' }}>
            {formatCurrency(ticketMedio)}
          </div>
        </div>

      </div>

      {/* Tabela de Formas de Pagamento */}
      <div className="card" style={{ maxWidth: '680px', padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--glass-border)', background: 'rgba(255, 255, 255, 0.02)' }}>
          <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)', margin: 0 }}>Vendas por Forma de Pagamento</h2>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ 
                borderBottom: '1px solid var(--glass-border)', 
                color: 'var(--ink-soft)', 
                fontSize: '11px', 
                textTransform: 'uppercase',
                letterSpacing: '0.05em' 
              }}>
                <th style={{ padding: '14px 20px' }}>Método</th>
                <th style={{ padding: '14px 20px' }}>Qtd. Pedidos</th>
                <th style={{ padding: '14px 20px', textAlign: 'right' }}>Total Acumulado</th>
              </tr>
            </thead>
            <tbody style={{ fontSize: '13.5px' }}>
              {paymentMethods.length === 0 ? (
                <tr>
                  <td colSpan="3" style={{ padding: '24px', textAlign: 'center', color: 'var(--ink-soft)' }}>
                    Nenhum dado registrado.
                  </td>
                </tr>
              ) : (
                paymentMethods.map((pm, idx) => (
                  <tr key={pm.metodo || idx} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.05)' }}>
                    <td style={{ padding: '14px 20px', fontWeight: 600, color: 'var(--ink)' }}>{pm.metodo || 'Outro'}</td>
                    <td style={{ padding: '14px 20px', color: 'var(--ink-soft)' }}>{pm.qtd || 0}</td>
                    <td style={{ padding: '14px 20px', textAlign: 'right', fontFamily: 'monospace', color: '#34d399', fontWeight: 700 }}>
                      {formatCurrency(pm.total)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}
