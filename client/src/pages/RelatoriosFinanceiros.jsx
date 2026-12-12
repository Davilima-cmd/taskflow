import { useCallback, useEffect, useState } from "react";
import api from "../services/api";

/**
 * Relatórios financeiros — caixa, inadimplência e faturamento, com filtro
 * de período e exportação em CSV (abre no Excel; mesmo conteúdo da tela).
 * Endpoints em /api/financeiro/relatorios/*.
 */

const fmt = (value) =>
  Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const fmtNumber = (value) => Number(value || 0).toLocaleString("pt-BR");

const fmtDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("pt-BR");
};

function primeiroDiaDoMes() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
}

function hojeISO() {
  return new Date().toISOString().slice(0, 10);
}

function exportarCsv(nomeArquivo, cabecalho, linhas) {
  const escapar = (value) => {
    const text = value === null || value === undefined ? "" : String(value);
    return `"${text.replace(/"/g, '""')}"`;
  };
  const csv =
    "\uFEFF" +
    [cabecalho, ...linhas]
      .map((linha) => linha.map(escapar).join(";"))
      .join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = nomeArquivo;
  link.click();
  URL.revokeObjectURL(url);
}

export default function RelatoriosFinanceiros() {
  const [from, setFrom] = useState(primeiroDiaDoMes());
  const [to, setTo] = useState(hojeISO());
  const [caixa, setCaixa] = useState(null);
  const [inadimplencia, setInadimplencia] = useState(null);
  const [faturamento, setFaturamento] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = {};
      if (from) params.from = from;
      if (to) params.to = to;
      const [{ data: c }, { data: i }, { data: f }] = await Promise.all([
        api.get("/financeiro/relatorios/caixa", { params }),
        api.get("/financeiro/relatorios/inadimplencia", { params: { ate: to || undefined } }),
        api.get("/financeiro/relatorios/faturamento", { params }),
      ]);
      setCaixa(c || null);
      setInadimplencia(i || null);
      setFaturamento(f || null);
    } catch (err) {
      setError(
        err.response?.data?.error || "Não foi possível carregar os relatórios.",
      );
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="k-page">
      <div className="k-page-head">
        <div>
          <div className="crumb">
            <i />
            Módulo 06 • Controladoria &amp; Tesouraria
          </div>
          <h1>Relatórios Financeiros</h1>
          <p>Caixa, inadimplência e faturamento do período.</p>
        </div>

        <div className="k-page-actions">
          <label className="t-muted" htmlFor="rel-from">
            De
            <input
              id="rel-from"
              type="date"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              style={{ marginLeft: 6, padding: "8px 10px", borderRadius: 8 }}
            />
          </label>
          <label className="t-muted" htmlFor="rel-to">
            Até
            <input
              id="rel-to"
              type="date"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              style={{ marginLeft: 6, padding: "8px 10px", borderRadius: 8 }}
            />
          </label>
          <button type="button" className="k-btn primary" onClick={load} disabled={loading}>
            <span className="ms ms-18">refresh</span>
            Atualizar
          </button>
        </div>
      </div>

      {error && (
        <div className="k-notice danger">
          <span className="ms ms-18">warning</span>
          {error}
        </div>
      )}

      {loading && !caixa ? (
        <div className="k-empty">Carregando relatórios...</div>
      ) : (
        <>
          {/* Caixa */}
          <div className="k-panel" style={{ padding: 0, overflow: "hidden", marginBottom: 20 }}>
            <div className="k-panel-head" style={{ padding: "18px 20px 0", flexWrap: "wrap" }}>
              <h2>Caixa — {fmt(caixa?.saldo)}</h2>
              <div className="k-toolbar-group">
                <span className="t-muted">
                  Entradas {fmt(caixa?.entradas)} · Saídas {fmt(caixa?.saidas)}
                </span>
                <button
                  type="button"
                  className="k-btn sm surface"
                  onClick={() =>
                    exportarCsv(
                      `Relatorio_Caixa_${from}_a_${to}.csv`,
                      ["Data", "Descrição", "Tipo", "Valor", "Origem"],
                      (caixa?.movimentos || []).map((m) => [
                        fmtDate(m.data),
                        m.descricao,
                        m.tipo === "entrada" ? "Entrada" : "Saída",
                        Number(m.valor || 0).toFixed(2).replace(".", ","),
                        m.origem || "",
                      ]),
                    )
                  }
                >
                  Exportar CSV
                </button>
              </div>
            </div>
            <div className="k-table-wrap">
              <table className="k-table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Descrição</th>
                    <th>Tipo</th>
                    <th>Origem</th>
                    <th style={{ textAlign: "right" }}>Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {(caixa?.movimentos || []).length === 0 ? (
                    <tr>
                      <td colSpan={5}>
                        <div className="k-empty">Sem movimentos de caixa no período.</div>
                      </td>
                    </tr>
                  ) : (
                    (caixa.movimentos || []).map((movimento, index) => (
                      <tr key={`${movimento.titulo_id}-${index}`}>
                        <td className="t-muted num">{fmtDate(movimento.data)}</td>
                        <td className="t-label-md t-ink">{movimento.descricao}</td>
                        <td>
                          <span className={`k-pill ${movimento.tipo === "entrada" ? "success" : "danger"}`}>
                            {movimento.tipo === "entrada" ? "Entrada" : "Saída"}
                          </span>
                        </td>
                        <td className="t-muted">{movimento.origem || "—"}</td>
                        <td className="num-cell">{fmt(movimento.valor)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Inadimplência */}
          <div className="k-panel" style={{ padding: 0, overflow: "hidden", marginBottom: 20 }}>
            <div className="k-panel-head" style={{ padding: "18px 20px 0", flexWrap: "wrap" }}>
              <h2>
                Inadimplência — {fmtNumber(inadimplencia?.totalTitulos)} título(s) ·{" "}
                {fmt(inadimplencia?.totalValor)}
              </h2>
              <div className="k-toolbar-group">
                <span className="t-muted">
                  {Object.entries(inadimplencia?.faixas || {})
                    .map(([faixa, dados]) => `${faixa} dias: ${dados.titulos}`)
                    .join(" · ")}
                </span>
                <button
                  type="button"
                  className="k-btn sm surface"
                  onClick={() =>
                    exportarCsv(
                      `Relatorio_Inadimplencia_${to}.csv`,
                      ["Título", "Descrição", "Vencimento", "Dias em atraso", "Faixa", "Valor"],
                      (inadimplencia?.titulos || []).map((t) => [
                        t.id,
                        t.description,
                        fmtDate(t.due_date),
                        t.dias_atraso === null ? "" : t.dias_atraso,
                        t.faixa,
                        Number(t.amount || 0).toFixed(2).replace(".", ","),
                      ]),
                    )
                  }
                >
                  Exportar CSV
                </button>
              </div>
            </div>
            <div className="k-table-wrap">
              <table className="k-table">
                <thead>
                  <tr>
                    <th>Título</th>
                    <th>Vencimento</th>
                    <th>Dias em atraso</th>
                    <th>Faixa</th>
                    <th style={{ textAlign: "right" }}>Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {(inadimplencia?.titulos || []).length === 0 ? (
                    <tr>
                      <td colSpan={5}>
                        <div className="k-empty">Nenhum título vencido até {fmtDate(to)}.</div>
                      </td>
                    </tr>
                  ) : (
                    (inadimplencia.titulos || []).map((titulo) => (
                      <tr key={titulo.id}>
                        <td>
                          <span className="t-label-md t-ink">{titulo.description}</span>
                          <div className="t-body-sm t-muted">#{titulo.id} · {titulo.status}</div>
                        </td>
                        <td className="t-muted num">{fmtDate(titulo.due_date)}</td>
                        <td className="t-muted num">
                          {titulo.dias_atraso === null ? "—" : fmtNumber(titulo.dias_atraso)}
                        </td>
                        <td>
                          <span className="k-pill danger">{titulo.faixa}</span>
                        </td>
                        <td className="num-cell">{fmt(titulo.amount)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Faturamento */}
          <div className="k-panel" style={{ padding: 0, overflow: "hidden" }}>
            <div className="k-panel-head" style={{ padding: "18px 20px 0", flexWrap: "wrap" }}>
              <h2>
                Faturamento — previsto {fmt(faturamento?.totalPrevisto)} · recebido{" "}
                {fmt(faturamento?.totalRecebido)} · a receber {fmt(faturamento?.totalAReceber)}
              </h2>
              <div className="k-toolbar-group">
                <button
                  type="button"
                  className="k-btn sm surface"
                  onClick={() =>
                    exportarCsv(
                      `Relatorio_Faturamento_${from}_a_${to}.csv`,
                      ["Mês", "Previsto", "Recebido", "A receber", "Títulos"],
                      (faturamento?.meses || []).map((m) => [
                        m.mes,
                        Number(m.previsto || 0).toFixed(2).replace(".", ","),
                        Number(m.recebido || 0).toFixed(2).replace(".", ","),
                        Number(m.aReceber || 0).toFixed(2).replace(".", ","),
                        m.titulos,
                      ]),
                    )
                  }
                >
                  Exportar CSV
                </button>
              </div>
            </div>
            <div className="k-table-wrap">
              <table className="k-table">
                <thead>
                  <tr>
                    <th>Mês</th>
                    <th style={{ textAlign: "right" }}>Previsto</th>
                    <th style={{ textAlign: "right" }}>Recebido</th>
                    <th style={{ textAlign: "right" }}>A receber</th>
                    <th style={{ textAlign: "right" }}>Títulos</th>
                  </tr>
                </thead>
                <tbody>
                  {(faturamento?.meses || []).length === 0 ? (
                    <tr>
                      <td colSpan={5}>
                        <div className="k-empty">Sem faturamento no período.</div>
                      </td>
                    </tr>
                  ) : (
                    (faturamento.meses || []).map((mes) => (
                      <tr key={mes.mes}>
                        <td className="t-label-md t-ink">{mes.mes}</td>
                        <td className="num-cell">{fmt(mes.previsto)}</td>
                        <td className="num-cell">{fmt(mes.recebido)}</td>
                        <td className="num-cell">{fmt(mes.aReceber)}</td>
                        <td className="num-cell">{fmtNumber(mes.titulos)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
