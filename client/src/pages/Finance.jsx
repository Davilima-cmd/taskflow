import React, { useState, useEffect } from 'react';
import axios from 'axios';

export default function Finance() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetchFinanceData = async () => {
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
  };

  useEffect(() => {
    fetchFinanceData();
  }, []);

  if (loading) {
    return (
      <div className="p-6 bg-slate-950 min-h-screen text-slate-400 flex items-center justify-center font-sans">
        Carregando dados financeiros...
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
  const ticketMedio = pedidos > 0 ? (faturamento / pedidos).toFixed(2) : '0.00';

  return (
    <div className="p-6 bg-slate-950 min-h-screen text-slate-100 font-sans">
      
      {/* Cabeçalho */}
      <div className="flex justify-between items-center border-b border-slate-800 pb-4 mb-6">
        <div>
          <h1 className="text-xl font-bold text-indigo-400">PAINEL FINANCEIRO</h1>
          <p className="text-xs text-slate-500">Visão geral das vendas e faturamento</p>
        </div>
        <button 
          onClick={fetchFinanceData}
          className="bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 px-3 py-2 rounded transition border border-slate-700"
        >
          🔄 Atualizar
        </button>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-amber-500/10 border border-amber-500/30 text-amber-400 rounded-xl text-xs">
          ⚠️ Não foi possível carregar os dados financeiros do servidor (Rota backend indisponível ou em construção).
        </div>
      )}

      {/* Cards de Métricas Principais */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
        
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-xl shadow-lg">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Faturamento Total</span>
          <div className="text-2xl font-bold text-indigo-400 mt-2">
            R$ {Number(summary.faturamento_total || 0).toFixed(2)}
          </div>
          <div className="text-xs text-slate-500 mt-1">{summary.total_pedidos || 0} pedidos no total</div>
        </div>

        <div className="bg-slate-900 border border-emerald-500/20 p-5 rounded-xl shadow-lg">
          <span className="text-xs font-semibold text-emerald-500 uppercase tracking-wider">Total Recebido (Pago)</span>
          <div className="text-2xl font-bold text-emerald-400 mt-2">
            R$ {Number(summary.total_pago || 0).toFixed(2)}
          </div>
        </div>

        <div className="bg-slate-900 border border-amber-500/20 p-5 rounded-xl shadow-lg">
          <span className="text-xs font-semibold text-amber-500 uppercase tracking-wider">A Receber (Pendente)</span>
          <div className="text-2xl font-bold text-amber-400 mt-2">
            R$ {Number(summary.total_pendente || 0).toFixed(2)}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-5 rounded-xl shadow-lg">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Ticket Médio</span>
          <div className="text-2xl font-bold text-slate-200 mt-2">
            R$ {ticketMedio}
          </div>
        </div>

      </div>

      {/* Tabela de Formas de Pagamento */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl max-w-2xl">
        <div className="p-4 border-b border-slate-800 bg-slate-900/50">
          <h2 className="text-sm font-semibold text-slate-300">Vendas por Forma de Pagamento</h2>
        </div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-800 text-slate-500 text-xs font-semibold uppercase">
              <th className="py-3 px-4">Método</th>
              <th className="py-3 px-4">Qtd. Pedidos</th>
              <th className="py-3 px-4 text-right">Total Acumulado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-sm">
            {paymentMethods.length === 0 ? (
              <tr><td colSpan="3" className="p-4 text-center text-slate-500">Nenhum dado registrado.</td></tr>
            ) : paymentMethods.map((pm, idx) => (
              <tr key={idx} className="hover:bg-slate-800/30 transition">
                <td className="py-3 px-4 font-medium text-slate-200">{pm.metodo}</td>
                <td className="py-3 px-4 text-slate-400">{pm.qtd}</td>
                <td className="py-3 px-4 text-right font-mono text-emerald-400 font-semibold">
                  R$ {Number(pm.total || 0).toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

    </div>
  );
}
