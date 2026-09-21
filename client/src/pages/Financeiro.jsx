import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../services/api";

/**
 * Gestão Financeira — layout fiel a frontend_html_reference · Image 7
 * (KPIs em bento grid obsidiana/âmbar, contas a receber e a pagar em tabela
 * com pills de status). Dados reais de /api/financeiro e /api/financeiro/summary.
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

const statusClass = (status = "") => {
  const value = String(status).toUpperCase();
  if (value === "PAGO") return "success";
  if (value === "ATRASADO") return "danger";
  if (value === "CANCELADO") return "";
  return "warn";
};

const EMPTY_FORM = {
  type: "RECEITA",
  description: "",
  amount: "",
  payment_method: "",
  category: "",
  due_date: "",
};

export default function Financeiro() {
  const [receivable, setReceivable] = useState([]);
  const [payable, setPayable] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("receivable");

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [{ data: r }, { data: p }, { data: s }] = await Promise.all([
        api.get("/financeiro", { params: { kind: "receivable" } }),
        api.get("/financeiro", { params: { kind: "payable" } }),
        api.get("/financeiro/summary"),
      ]);
      setReceivable(Array.isArray(r) ? r : []);
      setPayable(Array.isArray(p) ? p : []);
      setSummary(s || null);
    } catch (err) {
      setError(
        err.response?.data?.error || "Não foi possível carregar os lançamentos financeiros.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const markPaid = async (id) => {
    try {
      await api.post(`/financeiro/${id}/mark-paid`);
      await load();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao marcar como pago.");
    }
  };

  const cancel = async (id) => {
    try {
      await api.post(`/financeiro/${id}/cancel`);
      await load();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao cancelar lançamento.");
    }
  };

  const remove = async (id) => {
    if (!window.confirm("Excluir este lançamento?")) return;
    try {
      await api.delete(`/financeiro/${id}`);
      await load();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao excluir lançamento.");
    }
  };

  const submitForm = async (event) => {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setError("");
    try {
      await api.post("/financeiro", {
        type: form.type,
        description: form.description,
        amount: Number(form.amount || 0),
        payment_method: form.payment_method,
        category: form.category,
        due_date: form.due_date || null,
      });
      setForm(EMPTY_FORM);
      setFormOpen(false);
      await load();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao registrar lançamento.");
    } finally {
      setSaving(false);
    }
  };

  const rows = tab === "receivable" ? receivable : payable;

  const totals = useMemo(() => {
    const sum = (list, types) =>
      list
        .filter((item) => types.includes(String(item?.status || "").toUpperCase()))
        .reduce((acc, item) => acc + Number(item?.amount || 0), 0);

    return {
      receivablePaid: sum(receivable, ["PAGO"]),
      payablePaid: sum(payable, ["PAGO"]),
      receivableOverdue: sum(receivable, ["ATRASADO"]),
      payableOverdue: sum(payable, ["ATRASADO"]),
    };
  }, [receivable, payable]);

  return (
    <div className="k-page">
      <div className="k-page-head">
        <div>
          <div className="crumb">
            <i />
            Módulo 06 • Controladoria &amp; Tesouraria
          </div>
          <h1>Gestão Financeira</h1>
          <p>Contas a receber, contas a pagar, saldo consolidado e inadimplência.</p>
        </div>

        <div className="k-page-actions">
          <button type="button" className="k-btn surface" onClick={load} disabled={loading}>
            <span className="ms ms-18">refresh</span>
            Atualizar
          </button>

          <button
            type="button"
            className="k-btn primary"
            onClick={() => setFormOpen(true)}
            title="Registrar novo lançamento financeiro"
          >
            <span className="ms ms-18">add_circle</span>
            Lançamento Financeiro
          </button>
        </div>
      </div>

      {error && (
        <div className="k-notice danger">
          <span className="ms ms-18">warning</span>
          {error}
        </div>
      )}
      {/* KPIs financeiros */}
      <div className="k-grid-kpi">
        <div className="k-kpi obsidian">
          <div className="k-kpi-top">
            <span className="k-kpi-label">
              <span className="k-kpi-dot" style={{ width: 8, height: 8 }} />
              Saldo consolidado
            </span>
            <span className="ms k-kpi-icon">account_balance</span>
          </div>
          <div>
            <div className="k-kpi-value">{fmt(summary?.balance)}</div>
            <div className="k-kpi-sub">Recebíveis menos obrigações em aberto</div>
          </div>
          <div className="k-kpi-foot">
            <span>Posição líquida</span>
            <span className="k-pill">D-0</span>
          </div>
          <span className="k-kpi-watermark" />
        </div>

        <div className="k-kpi amber">
          <div className="k-kpi-top">
            <span className="k-kpi-label">
              <span className="k-kpi-dot" style={{ width: 8, height: 8 }} />
              Contas a receber
            </span>
            <span className="ms k-kpi-icon">payments</span>
          </div>
          <div>
            <div className="k-kpi-value">{fmt(summary?.total_receivable)}</div>
            <div className="k-kpi-sub">{fmt(summary?.receivable_pending)} pendentes de recebimento</div>
          </div>
          <div className="k-kpi-foot">
            <span>{fmtNumber(receivable.length)} lançamentos</span>
            <span className="k-pill obsidian">Receita</span>
          </div>
          <span className="k-kpi-watermark" />
        </div>

        <div className="k-kpi">
          <div className="k-kpi-top">
            <span className="k-kpi-label">
              <span className="k-kpi-dot" style={{ width: 8, height: 8 }} />
              Contas a pagar
            </span>
            <span className="ms k-kpi-icon">receipt_long</span>
          </div>
          <div>
            <div className="k-kpi-value">{fmt(summary?.total_payable)}</div>
            <div className="k-kpi-sub">{fmt(summary?.payable_pending)} pendentes de pagamento</div>
          </div>
          <div className="k-kpi-foot">
            <span>{fmtNumber(payable.length)} lançamentos</span>
            <span className="k-pill">Despesa</span>
          </div>
        </div>

        <div className="k-kpi">
          <div className="k-kpi-top">
            <span className="k-kpi-label">
              <span className="k-kpi-dot" style={{ width: 8, height: 8 }} />
              Em atraso
            </span>
            <span className="ms k-kpi-icon">notification_important</span>
          </div>
          <div>
            <div className="k-kpi-value">{fmt(summary?.overdue)}</div>
            <div className="k-kpi-sub">
              Recebíveis vencidos {fmt(totals.receivableOverdue)} · a pagar {fmt(totals.payableOverdue)}
            </div>
          </div>
          <div className="k-kpi-foot">
            <span>Inadimplência</span>
            <span className={`k-pill ${Number(summary?.overdue || 0) > 0 ? "danger" : "success"}`}>
              {Number(summary?.overdue || 0) > 0 ? "Atenção" : "Em dia"}
            </span>
          </div>
        </div>
      </div>
      {/* Lançamentos */}
      <div className="k-panel" style={{ padding: 0, overflow: "hidden" }}>
        <div className="k-panel-head" style={{ padding: "18px 20px 0", flexWrap: "wrap" }}>
          <h2>{tab === "receivable" ? "Contas a Receber" : "Contas a Pagar"}</h2>

          <div className="k-toolbar-group">
            <div className="k-seg">
              <button
                type="button"
                className={tab === "receivable" ? "active" : ""}
                onClick={() => setTab("receivable")}
              >
                A receber ({fmtNumber(receivable.length)})
              </button>
              <button
                type="button"
                className={tab === "payable" ? "active" : ""}
                onClick={() => setTab("payable")}
              >
                A pagar ({fmtNumber(payable.length)})
              </button>
            </div>
          </div>
        </div>

        {loading && rows.length === 0 ? (
          <div className="k-empty">Carregando lançamentos...</div>
        ) : (
          <div className="k-table-wrap">
            <table className="k-table">
              <thead>
                <tr>
                  <th>Descrição</th>
                  <th>Categoria</th>
                  <th>Pagamento</th>
                  <th>Vencimento</th>
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}>Valor</th>
                  <th style={{ textAlign: "right" }}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <div className="k-empty">
                        {tab === "receivable"
                          ? "Nenhuma conta a receber registrada."
                          : "Nenhuma conta a pagar registrada."}
                      </div>
                    </td>
                  </tr>
                ) : (
                  rows.map((record) => (
                    <tr key={record.id}>
                      <td>
                        <span className="t-label-md t-ink">
                          {record.description || "Sem descrição"}
                        </span>
                        <div className="t-body-sm t-muted">
                          #{record.id} · criado em {fmtDate(record.created_at)}
                        </div>
                      </td>
                      <td className="t-muted">{record.category || "—"}</td>
                      <td className="t-muted">
                        {record.payment_method ? String(record.payment_method).toUpperCase() : "—"}
                      </td>
                      <td className="t-muted num">{fmtDate(record.due_date)}</td>
                      <td>
                        <span className={`k-pill ${statusClass(record.status)}`}>
                          {record.status || "PENDENTE"}
                        </span>
                      </td>
                      <td className="num-cell">{fmt(record.amount)}</td>
                      <td style={{ textAlign: "right" }}>
                        <div className="k-row" style={{ justifyContent: "flex-end", gap: 6 }}>
                          {String(record.status || "").toUpperCase() !== "PAGO" &&
                            String(record.status || "").toUpperCase() !== "CANCELADO" && (
                              <>
                                <button
                                  type="button"
                                  className="k-btn sm primary"
                                  onClick={() => markPaid(record.id)}
                                  title="Marcar como pago"
                                >
                                  <span className="ms ms-16">task_alt</span>
                                  Pagar
                                </button>
                                <button
                                  type="button"
                                  className="k-btn sm ghost"
                                  onClick={() => cancel(record.id)}
                                  title="Cancelar lançamento"
                                >
                                  Cancelar
                                </button>
                              </>
                            )}

                          {String(record.status || "").toUpperCase() === "CANCELADO" && (
                            <button
                              type="button"
                              className="k-btn sm danger"
                              onClick={() => remove(record.id)}
                              title="Excluir lançamento cancelado"
                            >
                              <span className="ms ms-16">delete</span>
                              Excluir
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
      {/* Modal de novo lançamento */}
      {formOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setFormOpen(false)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label="Novo lançamento financeiro"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="k-row between" style={{ marginBottom: 16 }}>
              <h2>Novo lançamento financeiro</h2>
              <button
                type="button"
                className="k-icon-btn"
                onClick={() => setFormOpen(false)}
                aria-label="Fechar"
              >
                <span className="ms ms-18">close</span>
              </button>
            </div>

            <form onSubmit={submitForm}>
              <div className="k-field">
                <label htmlFor="fin-type">Tipo</label>
                <select
                  id="fin-type"
                  value={form.type}
                  onChange={(event) => setForm({ ...form, type: event.target.value })}
                >
                  <option value="RECEITA">Receita (a receber)</option>
                  <option value="DESPESA">Despesa (a pagar)</option>
                </select>
              </div>

              <div className="k-field">
                <label htmlFor="fin-description">Descrição</label>
                <input
                  id="fin-description"
                  type="text"
                  required
                  placeholder="Ex: Pedido #1024 - Cliente Balcão"
                  value={form.description}
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                />
              </div>

              <div className="k-row" style={{ gap: 12, alignItems: "flex-start" }}>
                <div className="k-field k-fill">
                  <label htmlFor="fin-amount">Valor (R$)</label>
                  <input
                    id="fin-amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    placeholder="0,00"
                    value={form.amount}
                    onChange={(event) => setForm({ ...form, amount: event.target.value })}
                  />
                </div>

                <div className="k-field k-fill">
                  <label htmlFor="fin-due">Vencimento</label>
                  <input
                    id="fin-due"
                    type="date"
                    value={form.due_date}
                    onChange={(event) => setForm({ ...form, due_date: event.target.value })}
                  />
                </div>
              </div>

              <div className="k-row" style={{ gap: 12, alignItems: "flex-start" }}>
                <div className="k-field k-fill">
                  <label htmlFor="fin-payment">Forma de pagamento</label>
                  <input
                    id="fin-payment"
                    type="text"
                    placeholder="PIX, DINHEIRO, CARTAO..."
                    value={form.payment_method}
                    onChange={(event) => setForm({ ...form, payment_method: event.target.value })}
                  />
                </div>

                <div className="k-field k-fill">
                  <label htmlFor="fin-category">Categoria</label>
                  <input
                    id="fin-category"
                    type="text"
                    placeholder="Vendas, Insumos, Operacional..."
                    value={form.category}
                    onChange={(event) => setForm({ ...form, category: event.target.value })}
                  />
                </div>
              </div>

              <div className="k-row" style={{ justifyContent: "flex-end", marginTop: 8 }}>
                <button
                  type="button"
                  className="k-btn ghost"
                  onClick={() => setFormOpen(false)}
                  disabled={saving}
                >
                  Cancelar
                </button>
                <button type="submit" className="k-btn primary" disabled={saving}>
                  <span className="ms ms-18">save</span>
                  {saving ? "Salvando..." : "Registrar lançamento"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}