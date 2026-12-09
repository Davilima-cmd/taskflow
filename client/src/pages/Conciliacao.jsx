import { useCallback, useEffect, useState } from "react";
import api from "../services/api";

/**
 * Conciliação bancária — importa o OFX do banco, casa as linhas com os
 * títulos de contas a pagar/receber e deixa o operador confirmar ou
 * rejeitar cada casamento. O casamento automático (valor+data exatos ou
 * "Pedido #N" no memo) já baixa o título na importação; o provável vira
 * sugestão nesta tela. Endpoints em /api/financeiro/conciliacao/*.
 */

const fmt = (value) =>
  Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const fmtDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("pt-BR");
};

const statusClass = (status = "") => {
  const value = String(status).toUpperCase();
  if (value === "CASADO") return "success";
  if (value === "SUGERIDO") return "warn";
  if (value === "IGNORADO") return "danger";
  return "";
};

export default function Conciliacao() {
  const [imports, setImports] = useState([]);
  const [linhas, setLinhas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [importando, setImportando] = useState(false);
  const [error, setError] = useState("");
  const [resultado, setResultado] = useState(null);
  const [filtroStatus, setFiltroStatus] = useState("");
  const [filtroImport, setFiltroImport] = useState("");
  const [tituloManual, setTituloManual] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = {};
      if (filtroStatus) params.status = filtroStatus;
      if (filtroImport) params.import_id = filtroImport;
      const [{ data: listaImports }, { data: listaLinhas }] = await Promise.all([
        api.get("/financeiro/conciliacao/imports"),
        api.get("/financeiro/conciliacao", { params }),
      ]);
      setImports(Array.isArray(listaImports) ? listaImports : []);
      setLinhas(Array.isArray(listaLinhas) ? listaLinhas : []);
    } catch (err) {
      setError(
        err.response?.data?.error || "Não foi possível carregar a conciliação.",
      );
    } finally {
      setLoading(false);
    }
  }, [filtroStatus, filtroImport]);

  useEffect(() => {
    load();
  }, [load]);

  const importarArquivo = async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file || importando) return;

    setImportando(true);
    setError("");
    setResultado(null);
    try {
      const conteudo = await file.text();
      const { data } = await api.post("/financeiro/conciliacao/importar", {
        nome_arquivo: file.name,
        conteudo,
      });
      setResultado(data);
      await load();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao importar o arquivo OFX.");
    } finally {
      setImportando(false);
    }
  };

  const confirmar = async (linha, tituloId) => {
    try {
      await api.post(`/financeiro/conciliacao/${linha.id}/confirmar`, {
        financial_record_id: tituloId || null,
      });
      await load();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao confirmar casamento.");
    }
  };

  const rejeitar = async (linha) => {
    try {
      await api.post(`/financeiro/conciliacao/${linha.id}/rejeitar`, {});
      await load();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao rejeitar casamento.");
    }
  };

  const reabrir = async (linha) => {
    try {
      await api.post(`/financeiro/conciliacao/${linha.id}/reabrir`, {});
      await load();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao reabrir linha.");
    }
  };

  return (
    <div className="k-page">
      <div className="k-page-head">
        <div>
          <div className="crumb">
            <i />
            Módulo 06 • Controladoria &amp; Tesouraria
          </div>
          <h1>Conciliação Bancária</h1>
          <p>Importe o OFX do banco e case cada linha com um título a pagar ou a receber.</p>
        </div>

        <div className="k-page-actions">
          <button type="button" className="k-btn surface" onClick={load} disabled={loading}>
            <span className="ms ms-18">refresh</span>
            Atualizar
          </button>

          <label className="k-btn primary" style={{ cursor: "pointer" }}>
            <span className="ms ms-18">upload</span>
            {importando ? "Importando..." : "Importar OFX"}
            <input
              type="file"
              accept=".ofx,text/plain"
              onChange={importarArquivo}
              disabled={importando}
              style={{ display: "none" }}
            />
          </label>
        </div>
      </div>

      {error && (
        <div className="k-notice danger">
          <span className="ms ms-18">warning</span>
          {error}
        </div>
      )}

      {resultado && (
        <div className="k-notice">
          <span className="ms ms-18">check_circle</span>
          Importação #{resultado.importacao?.id}: {resultado.importadas} linha(s) nova(s)
          {resultado.duplicadas > 0 ? `, ${resultado.duplicadas} duplicada(s) ignorada(s)` : ""}
          {`, ${resultado.baixados?.length || 0} baixa(s) automática(s)`}
          {`, ${resultado.sugestoes?.length || 0} sugestão(ões) para confirmar.`}
          {Array.isArray(resultado.erros) && resultado.erros.length > 0 && (
            <span> {resultado.erros.length} baixa(s) automática(s) falharam — as linhas ficaram pendentes.</span>
          )}
        </div>
      )}

      <div className="k-panel" style={{ padding: 0, overflow: "hidden" }}>
        <div className="k-panel-head" style={{ padding: "18px 20px 0", flexWrap: "wrap" }}>
          <h2>Linhas do extrato</h2>

          <div className="k-toolbar-group">
            <select
              value={filtroStatus}
              onChange={(event) => setFiltroStatus(event.target.value)}
              aria-label="Filtrar por status"
            >
              <option value="">Todos os status</option>
              <option value="PENDENTE">Pendente</option>
              <option value="SUGERIDO">Sugerido</option>
              <option value="CASADO">Casado</option>
              <option value="IGNORADO">Ignorado</option>
            </select>

            <select
              value={filtroImport}
              onChange={(event) => setFiltroImport(event.target.value)}
              aria-label="Filtrar por importação"
            >
              <option value="">Todas as importações</option>
              {imports.map((imp) => (
                <option key={imp.id} value={imp.id}>
                  #{imp.id} · {imp.nome_arquivo || "OFX"} · {fmtDate(imp.created_at)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading && linhas.length === 0 ? (
          <div className="k-empty">Carregando linhas...</div>
        ) : (
          <div className="k-table-wrap">
            <table className="k-table">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Descrição</th>
                  <th>Memo</th>
                  <th>Status</th>
                  <th>Sugestão</th>
                  <th style={{ textAlign: "right" }}>Valor</th>
                  <th style={{ textAlign: "right" }}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {linhas.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <div className="k-empty">
                        Nenhuma linha importada. Importe o arquivo OFX exportado pelo banco.
                      </div>
                    </td>
                  </tr>
                ) : (
                  linhas.map((linha) => (
                    <tr key={linha.id}>
                      <td className="t-muted num">{fmtDate(linha.data)}</td>
                      <td>
                        <span className="t-label-md t-ink">
                          {linha.descricao || linha.tipo || "Sem descrição"}
                        </span>
                        <div className="t-body-sm t-muted">
                          FITID {linha.fitid || "—"}
                        </div>
                      </td>
                      <td className="t-muted">{linha.memo || "—"}</td>
                      <td>
                        <span className={`k-pill ${statusClass(linha.status)}`}>
                          {linha.status || "PENDENTE"}
                        </span>
                      </td>
                      <td className="t-muted">
                        {linha.status === "CASADO"
                          ? `Título #${linha.financial_record_id}`
                          : linha.sugestao_financial_record_id
                            ? `Título #${linha.sugestao_financial_record_id} — ${linha.sugestao_motivo || ""}`
                            : "—"}
                      </td>
                      <td className="num-cell">{fmt(linha.valor)}</td>
                      <td style={{ textAlign: "right" }}>
                        <div className="k-row" style={{ justifyContent: "flex-end", gap: 6 }}>
                          {(linha.status === "PENDENTE" || linha.status === "SUGERIDO") && (
                            <>
                              {linha.sugestao_financial_record_id && (
                                <button
                                  type="button"
                                  className="k-btn sm primary"
                                  onClick={() => confirmar(linha, linha.sugestao_financial_record_id)}
                                  title="Confirmar o casamento sugerido"
                                >
                                  <span className="ms ms-16">task_alt</span>
                                  Confirmar sugestão
                                </button>
                              )}

                              <input
                                type="number"
                                min="1"
                                placeholder="Título #"
                                aria-label="Título para casamento manual"
                                value={tituloManual[linha.id] || ""}
                                onChange={(event) =>
                                  setTituloManual({ ...tituloManual, [linha.id]: event.target.value })
                                }
                                style={{ width: 90, padding: "6px 8px", borderRadius: 8 }}
                              />
                              <button
                                type="button"
                                className="k-btn sm ghost"
                                disabled={!tituloManual[linha.id]}
                                onClick={() => confirmar(linha, Number(tituloManual[linha.id]))}
                                title="Casar manualmente com o título informado"
                              >
                                Casar
                              </button>

                              <button
                                type="button"
                                className="k-btn sm ghost"
                                onClick={() => rejeitar(linha)}
                                title="Rejeitar o casamento desta linha"
                              >
                                Ignorar
                              </button>
                            </>
                          )}

                          {linha.status === "IGNORADO" && (
                            <button
                              type="button"
                              className="k-btn sm ghost"
                              onClick={() => reabrir(linha)}
                              title="Voltar a linha para pendente"
                            >
                              Reabrir
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
