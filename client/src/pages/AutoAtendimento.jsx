import { useCallback, useEffect, useState } from "react";
import api from "../services/api";

/**
 * Autoatendimento (operador) — pedidos vindos do fluxo público /pedir.
 * Endpoints reais: GET /api/autoatendimento, /summary, /:id,
 * POST /:id/mark-paid e /receipts/:id/validate.
 * Visual: design system "Kinetic Enterprise" (tokens --k-*).
 */

const fmtBRL = (value) =>
  Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const fmtDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("pt-BR");
};

const fmtTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
};

const statusPill = (status = "") => {
  const value = String(status).toLowerCase();
  if (value.includes("pago") || value === "autorizado") return "success";
  if (value.includes("pendente")) return "warn";
  if (value.includes("recha") || value.includes("cancel")) return "danger";
  return "";
};

const receiptPill = (status = "") => {
  const value = String(status).toUpperCase();
  if (value === "AUTORIZADO") return "success";
  if (value === "RECHAZADO") return "danger";
  return "warn";
};

export default function AutoAtendimento() {
  const [orders, setOrders] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [detail, setDetail] = useState(null); // pedido + receipts
  const [detailLoading, setDetailLoading] = useState(false);
  const [notice, setNotice] = useState(null); // { type, text }

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [listRes, sumRes] = await Promise.all([
        api.get("/autoatendimento"),
        api.get("/autoatendimento/summary").catch(() => ({ data: null })),
      ]);
      setOrders(Array.isArray(listRes.data) ? listRes.data : []);
      setSummary(sumRes.data || null);
    } catch (err) {
      setError(
        err.response?.data?.error || "Erro ao carregar os pedidos do autoatendimento.",
      );
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const markPaid = async (order) => {
    setBusyId(order.id);
    setNotice(null);
    try {
      await api.post(`/autoatendimento/${order.id}/mark-paid`);
      setNotice({
        type: "success",
        text: `Pedido #${order.id} marcado como pago.`,
      });
      await load();
    } catch (err) {
      setNotice({
        type: "danger",
        text: err.response?.data?.error || "Erro ao autorizar o pagamento.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const openDetail = async (order) => {
    setDetailLoading(true);
    setDetail({ order, receipts: [] });
    setNotice(null);
    try {
      const { data } = await api.get(`/autoatendimento/${order.id}`);
      setDetail({
        order: data || order,
        receipts: Array.isArray(data?.receipts) ? data.receipts : [],
      });
    } catch (err) {
      setNotice({
        type: "danger",
        text: err.response?.data?.error || "Erro ao carregar os recibos do pedido.",
      });
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const validateReceipt = async (receipt, status) => {
    setNotice(null);
    try {
      await api.post(`/autoatendimento/receipts/${receipt.id}/validate`, { status });
      setNotice({
        type: status === "AUTORIZADO" ? "success" : "danger",
        text:
          status === "AUTORIZADO"
            ? "Recibo autorizado e pagamento sincronizado com o financeiro."
            : "Recibo rejeitado.",
      });
      // Atualiza o estado local do recibo sem recarregar a lista inteira
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              receipts: prev.receipts.map((r) =>
                r.id === receipt.id ? { ...r, status } : r,
              ),
            }
          : prev,
      );
      await load();
    } catch (err) {
      setNotice({
        type: "danger",
        text: err.response?.data?.error || "Erro ao validar o comprovante.",
      });
    }
  };

  const receiptsPending = (summary?.receipts || [])
    .filter((r) => String(r.status).toUpperCase() === "PENDENTE")
    .reduce((acc, r) => acc + Number(r.total || 0), 0);

  return (
    <div className="k-page">
      <div className="k-page-head">
        <div>
          <div className="crumb">
            <i>Operação</i>
            <span className="ms ms-16">chevron_right</span>
            <span className="t-muted">Autoatendimento</span>
          </div>
          <h1>Pedidos do autoatendimento</h1>
          <p>
            Pedidos feitos pelos clientes no cardápio digital (/pedir) e validação de
            comprovantes.
          </p>
        </div>
        <div className="k-page-actions">
          <button type="button" className="k-btn surface" onClick={load} disabled={loading}>
            <span className="ms ms-18">refresh</span> Atualizar
          </button>
        </div>
      </div>

      {notice && (
        <div className={`k-notice ${notice.type}`}>
          <span className="ms ms-18">
            {notice.type === "success" ? "task_alt" : "warning"}
          </span>
          {notice.text}
        </div>
      )}

      {error && (
        <div className="k-notice danger">
          <span className="ms ms-18">warning</span> {error}
        </div>
      )}

      <div className="k-grid-kpi">
        <div className="k-kpi obsidian">
          <div className="k-kpi-top">
            <span className="k-kpi-label">
              <span className="k-kpi-dot" style={{ width: 8, height: 8 }} />
              Pedidos recebidos
            </span>
            <span className="ms k-kpi-icon">storefront</span>
          </div>
          <div>
            <div className="k-kpi-value">{Number(summary?.total ?? 0)}</div>
            <div className="k-kpi-sub">Total de pedidos via cardápio digital</div>
          </div>
          <div className="k-kpi-foot">
            <span className="k-pill obsidian">/pedir</span>
          </div>
          <span className="k-kpi-watermark" />
        </div>

        <div className="k-kpi amber">
          <div className="k-kpi-top">
            <span className="k-kpi-label">
              <span className="k-kpi-dot" style={{ width: 8, height: 8 }} />
              Pagos
            </span>
            <span className="ms k-kpi-icon">task_alt</span>
          </div>
          <div>
            <div className="k-kpi-value">{Number(summary?.paid ?? 0)}</div>
            <div className="k-kpi-sub">Pagamentos confirmados pelo operador</div>
          </div>
          <div className="k-kpi-foot">
            <span className="k-pill obsidian">Confirmados</span>
          </div>
          <span className="k-kpi-watermark" />
        </div>

        <div className="k-kpi">
          <div className="k-kpi-top">
            <span
              className="k-kpi-dot"
              style={{ width: 8, height: 8, background: "var(--k-accent)" }}
            />
            <span className="k-kpi-label">Pendentes</span>
            <span className="ms k-kpi-icon">hourglass_top</span>
          </div>
          <div>
            <div className="k-kpi-value">{Number(summary?.pending ?? 0)}</div>
            <div className="k-kpi-sub">Aguardando pagamento ou conferência</div>
          </div>
          <div className="k-kpi-foot">
            <span className="k-pill warn">Aguardando</span>
          </div>
        </div>

        <div className="k-kpi">
          <div className="k-kpi-top">
            <span
              className="k-kpi-dot"
              style={{ width: 8, height: 8, background: "var(--k-danger)" }}
            />
            <span className="k-kpi-label">Recibos a validar</span>
            <span className="ms k-kpi-icon">receipt_long</span>
          </div>
          <div>
            <div className="k-kpi-value">{receiptsPending}</div>
            <div className="k-kpi-sub">Comprovantes pendentes de análise</div>
          </div>
          <div className="k-kpi-foot">
            <span className="k-pill danger">Ação necessária</span>
          </div>
        </div>
      </div>

      <div className="k-card flush">
        <div className="k-toolbar">
          <div className="k-toolbar-group">
            <span className="k-chip">
              <span className="ms ms-16">list</span> {orders.length} pedidos
            </span>
          </div>
        </div>
        <div className="k-table-wrap">
          <table className="k-table">
            <thead>
              <tr>
                <th>Pedido</th>
                <th>Cliente</th>
                <th className="num-cell">Total</th>
                <th>Pagamento</th>
                <th>Status</th>
                <th>Recebido</th>
                <th style={{ textAlign: "right" }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7}>
                    <div className="k-loading-inline">
                      <span className="k-spinner" style={{ marginRight: 10 }} />
                      Carregando pedidos...
                    </div>
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <div className="k-empty">
                      <span className="ms ms-24">storefront</span>
                      Nenhum pedido de autoatendimento registrado ainda.
                    </div>
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <strong>#{order.id}</strong>
                      <div className="t-muted" style={{ fontSize: 12 }}>
                        {order.title || "Pedido do cardápio"}
                      </div>
                    </td>
                    <td>{order.cliente || order.customer_name || "—"}</td>
                    <td className="num-cell">{fmtBRL(order.valor_total)}</td>
                    <td>{order.forma_pagamento || "—"}</td>
                    <td>
                      <span className={`k-pill ${statusPill(order.status_pagamento)}`}>
                        <span className="k-dot" />
                        {order.status_pagamento || "Pendente"}
                      </span>
                    </td>
                    <td className="t-muted">
                      {fmtDate(order.created_at)} · {fmtTime(order.created_at)}
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                        <button
                          type="button"
                          className="k-btn sm primary"
                          disabled={busyId === order.id}
                          onClick={() => markPaid(order)}
                        >
                          <span className="ms ms-16">paid</span> Marcar pago
                        </button>
                        <button
                          type="button"
                          className="k-btn sm ghost"
                          onClick={() => openDetail(order)}
                        >
                          <span className="ms ms-16">receipt_long</span> Recibos
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {detail && (
        <div
          className="k-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDetail(null);
          }}
        >
          <div className="k-modal" role="dialog" aria-modal="true">
            <div className="k-modal-head">
              <div>
                <h2>Recibos do pedido #{detail.order.id}</h2>
                <p className="t-muted" style={{ fontSize: 12, margin: "4px 0 0" }}>
                  {detail.order.cliente || "Cliente"} · {fmtBRL(detail.order.valor_total)} ·{" "}
                  {detail.order.forma_pagamento || "—"}
                </p>
              </div>
              <button
                type="button"
                className="k-icon-btn"
                onClick={() => setDetail(null)}
                aria-label="Fechar"
              >
                <span className="ms ms-18">close</span>
              </button>
            </div>

            {detailLoading ? (
              <div className="k-loading-inline" style={{ padding: "24px 0" }}>
                <span className="k-spinner" style={{ marginRight: 10 }} />
                Carregando recibos...
              </div>
            ) : detail.receipts.length === 0 ? (
              <div className="k-empty">
                <span className="ms ms-24">receipt_long</span>
                Nenhum comprovante enviado para este pedido.
              </div>
            ) : (
              <ul className="aa-receipts">
                {detail.receipts.map((r) => (
                  <li key={r.id} className="aa-receipt">
                    <div className="aa-receipt-media">
                      {r.image_url ? (
                        <img src={r.image_url} alt={`Comprovante #${r.id}`} />
                      ) : (
                        <span className="ms ms-24">image_not_supported</span>
                      )}
                    </div>
                    <div className="aa-receipt-info">
                      <strong>
                        {r.customer_name || "Cliente"} · recibo #{r.id}
                      </strong>
                      <span className={`k-pill ${receiptPill(r.status)}`}>
                        <span className="k-dot" />
                        {r.status || "PENDENTE"}
                      </span>
                    </div>
                    <div className="aa-receipt-actions">
                      <button
                        type="button"
                        className="k-btn sm primary"
                        disabled={String(r.status).toUpperCase() === "AUTORIZADO"}
                        onClick={() => validateReceipt(r, "AUTORIZADO")}
                      >
                        <span className="ms ms-16">check</span> Autorizar
                      </button>
                      <button
                        type="button"
                        className="k-btn sm danger"
                        disabled={String(r.status).toUpperCase() === "RECHAZADO"}
                        onClick={() => validateReceipt(r, "RECHAZADO")}
                      >
                        <span className="ms ms-16">close</span> Rejeitar
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
