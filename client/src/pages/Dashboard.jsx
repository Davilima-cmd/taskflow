import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../services/api";

/**
 * Dashboard — KPIs operacionais reais no padrão visual Kinetic
 * (frontend_html_reference · Image 5: Bento Grid com cartões obsidiana/âmbar).
 * Dados 100% vindos de /api/dashboard/* — nenhum valor mockado.
 */

const fmtBRL = (value) =>
  Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const fmtNumber = (value) => Number(value || 0).toLocaleString("pt-BR");

const fmtDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const statusTone = (status = "") => {
  const value = String(status).toUpperCase();
  if (value.includes("CONCLU")) return "success";
  if (value.includes("ATRAS")) return "danger";
  if (value.includes("PENDENTE") || value.includes("PRODU")) return "warn";
  return "";
};

export default function Dashboard() {
  const [kpis, setKpis] = useState(null);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [k, r] = await Promise.all([
        api.get("/dashboard/kpis"),
        api.get("/dashboard/recent-sales", { params: { limit: 8 } }).catch(() => ({ data: [] })),
      ]);
      setKpis(k.data || null);
      setRecent(Array.isArray(r.data) ? r.data : []);
      setUpdatedAt(new Date());
    } catch (e) {
      setError(e.response?.data?.error || "Erro ao carregar indicadores.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [load]);

  const byStatus = Array.isArray(kpis?.ordersByStatus) ? kpis.ordersByStatus : [];
  const alerts = Array.isArray(kpis?.financeAlerts) ? kpis.financeAlerts : [];
  const bySeller = Array.isArray(kpis?.salesBySeller) ? kpis.salesBySeller : [];
  const byPayment = Array.isArray(kpis?.salesByPayment) ? kpis.salesByPayment : [];
  const selfServiceOrders = Number(kpis?.selfService?.totalOrders || 0);

  const receiptsTotal = useMemo(
    () =>
      (Array.isArray(kpis?.selfService?.receipts) ? kpis.selfService.receipts : []).reduce(
        (acc, item) => acc + Number(item?.total || 0),
        0,
      ),
    [kpis],
  );

  const totalOrders = useMemo(
    () => byStatus.reduce((acc, item) => acc + Number(item?.total || 0), 0),
    [byStatus],
  );

  const maxSeller = Math.max(1, ...bySeller.map((item) => Number(item?.total) || 0));
  const maxPayment = Math.max(1, ...byPayment.map((item) => Number(item?.total) || 0));
  const maxStatus = Math.max(1, ...byStatus.map((item) => Number(item?.total) || 0));

  const exportCsv = () => {
    if (recent.length === 0) return;
    const header = "id;titulo;cliente;vendedor;forma_pagamento;status_pagamento;total;criado_em";
    const lines = recent.map((order) =>
      [
        order.id,
        order.title || "",
        order.cliente || "",
        order.seller_name || "",
        order.forma_pagamento || "",
        order.status_pagamento || "",
        Number(order.valor_total || 0).toFixed(2).replace(".", ","),
        order.created_at || "",
      ]
        .map((cell) => String(cell).replace(/;/g, ","))
        .join(";"),
    );
    const blob = new Blob([`${header}\n${lines.join("\n")}`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `vendas-recentes-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !kpis) {
    return (
      <div className="k-loading-inline">
        <span className="k-spinner" style={{ marginRight: 10 }} /> Carregando indicadores...
      </div>
    );
  }

  return (
    <div className="k-page">
      <div className="k-page-head">
        <div>
          <div className="crumb">
            <i />
            Painel operacional
            <span className="t-muted">
              • atualizado às{" "}
              {updatedAt
                ? updatedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
                : "--:--"}
            </span>
          </div>
          <h1>Dashboard</h1>
          <p>Indicadores reais de vendas, pedidos, autoatendimento e financeiro.</p>
        </div>

        <div className="k-page-actions">
          <button
            type="button"
            className="k-btn surface"
            onClick={exportCsv}
            disabled={recent.length === 0}
            title="Exportar as vendas recentes em CSV"
          >
            <span className="ms ms-18">file_download</span>
            Exportar CSV
          </button>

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
      <div className="k-grid-kpi">
        <div className="k-kpi amber">
          <div className="k-kpi-top">
            <span className="k-kpi-label">
              <span className="k-kpi-dot" style={{ width: 8, height: 8 }} />
              Faturamento hoje
            </span>
            <span className="ms k-kpi-icon">payments</span>
          </div>
          <div>
            <div className="k-kpi-value">{fmtBRL(kpis?.todaySales)}</div>
            <div className="k-kpi-sub">{fmtNumber(kpis?.todayCount)} pedidos registrados hoje</div>
          </div>
          <div className="k-kpi-foot">
            <span>Fluxo do dia</span>
            <span className="k-pill obsidian">Hoje</span>
          </div>
          <span className="k-kpi-watermark" />
        </div>

        <div className="k-kpi obsidian">
          <div className="k-kpi-top">
            <span className="k-kpi-label">
              <span className="k-kpi-dot" style={{ width: 8, height: 8 }} />
              Faturamento no mês
            </span>
            <span className="ms k-kpi-icon">account_balance</span>
          </div>
          <div>
            <div className="k-kpi-value">{fmtBRL(kpis?.monthSales)}</div>
            <div className="k-kpi-sub">{fmtNumber(kpis?.monthCount)} pedidos no mês corrente</div>
          </div>
          <div className="k-kpi-foot">
            <span>Acumulado mensal</span>
            <span className="k-pill">
              {new Date().toLocaleDateString("pt-BR", { month: "short" })}
            </span>
          </div>
          <span className="k-kpi-watermark" />
        </div>

        <div className="k-kpi">
          <div className="k-kpi-top">
            <span className="k-kpi-label">
              <span className="k-kpi-dot" style={{ width: 8, height: 8 }} />
              Pedidos no quadro
            </span>
            <span className="ms k-kpi-icon">view_kanban</span>
          </div>
          <div>
            <div className="k-kpi-value">{fmtNumber(totalOrders)}</div>
            <div className="k-kpi-sub">
              {byStatus.length > 0
                ? `${byStatus.length} colunas ativas no funil de pedidos`
                : "Nenhuma coluna com pedidos"}
            </div>
          </div>
          <div className="k-kpi-foot">
            <span>Funil de pedidos</span>
            <span className="k-pill">Kanban</span>
          </div>
        </div>

        <div className="k-kpi">
          <div className="k-kpi-top">
            <span className="k-kpi-label">
              <span className="k-kpi-dot" style={{ width: 8, height: 8 }} />
              Autoatendimento
            </span>
            <span className="ms k-kpi-icon">qr_code_scanner</span>
          </div>
          <div>
            <div className="k-kpi-value">{fmtNumber(selfServiceOrders)}</div>
            <div className="k-kpi-sub">{fmtNumber(receiptsTotal)} comprovantes de pagamento</div>
          </div>
          <div className="k-kpi-foot">
            <span>Origem self-order</span>
            <span className="k-pill">Pedidos</span>
          </div>
        </div>
      </div>
      {/* Distribuição de pedidos e alertas */}
      <div className="k-grid-2">
        <div className="k-panel">
          <div className="k-panel-head">
            <h2>Status dos pedidos</h2>
            <span className="k-pill">{fmtNumber(totalOrders)} no total</span>
          </div>

          {byStatus.length === 0 ? (
            <div className="k-empty">Sem pedidos para exibir.</div>
          ) : (
            <div className="k-col" style={{ gap: 14 }}>
              {byStatus.map((item, index) => (
                <div key={`${item?.status}-${index}`}>
                  <div className="k-row between" style={{ marginBottom: 6 }}>
                    <span className="t-label-md t-ink">{item?.status || "Sem status"}</span>
                    <span className="t-label-md t-muted num">{fmtNumber(item?.total)}</span>
                  </div>
                  <div className={`k-bar ${statusTone(item?.status) === "success" ? "success" : ""}`}>
                    <span
                      style={{ width: `${Math.round(((Number(item?.total) || 0) / maxStatus) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="k-panel">
          <div className="k-panel-head">
            <h2>Alertas financeiros</h2>
            <span className="k-pill warn">Vencem em 7 dias</span>
          </div>

          {alerts.length === 0 ? (
            <div className="k-empty">Nenhum lançamento pendente ou atrasado.</div>
          ) : (
            <div className="k-list">
              {alerts.map((item, index) => {
                const overdue = String(item?.status || "").toUpperCase() === "ATRASADO";
                return (
                  <div className="k-list-row" key={`${item?.type}-${item?.status}-${index}`}>
                    <div>
                      <div className="t-label-lg t-ink">{item?.type || "LANÇAMENTO"}</div>
                      <div className="t-body-sm t-muted">
                        {fmtNumber(item?.count)} lançamento(s) · {item?.status || "SEM STATUS"}
                      </div>
                    </div>
                    <span className={`k-pill ${overdue ? "danger" : "warn"}`}>
                      {fmtBRL(item?.total)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Desempenho por vendedor e forma de pagamento */}
      <div className="k-grid-2">
        <div className="k-panel">
          <div className="k-panel-head">
            <h2>Por vendedor</h2>
            <span className="k-pill">{bySeller.length} vendedores</span>
          </div>

          {bySeller.length === 0 ? (
            <div className="k-empty">Sem dados de vendedores.</div>
          ) : (
            <div className="k-col" style={{ gap: 14 }}>
              {bySeller.map((item, index) => (
                <div key={`${item?.seller}-${index}`}>
                  <div className="k-row between" style={{ marginBottom: 6 }}>
                    <span className="t-label-md t-ink">{item?.seller || "Sem vendedor"}</span>
                    <span className="t-label-md t-muted num">
                      {fmtNumber(item?.total_orders)} ped. · {fmtBRL(item?.total)}
                    </span>
                  </div>
                  <div className="k-bar success">
                    <span
                      style={{ width: `${Math.round(((Number(item?.total) || 0) / maxSeller) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="k-panel">
          <div className="k-panel-head">
            <h2>Por forma de pagamento</h2>
            <span className="k-pill">{byPayment.length} métodos</span>
          </div>

          {byPayment.length === 0 ? (
            <div className="k-empty">Sem dados de pagamento.</div>
          ) : (
            <div className="k-col" style={{ gap: 14 }}>
              {byPayment.map((item, index) => (
                <div key={`${item?.metodo}-${index}`}>
                  <div className="k-row between" style={{ marginBottom: 6 }}>
                    <span className="t-label-md t-ink">{item?.metodo || "Não informado"}</span>
                    <span className="t-label-md t-muted num">
                      {fmtNumber(item?.qtd)} · {fmtBRL(item?.total)}
                    </span>
                  </div>
                  <div className="k-bar">
                    <span
                      style={{ width: `${Math.round(((Number(item?.total) || 0) / maxPayment) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Vendas recentes */}
      <div className="k-panel" style={{ padding: 0, overflow: "hidden" }}>
        <div className="k-panel-head" style={{ padding: "18px 20px 0" }}>
          <h2>Vendas recentes</h2>
          <span className="k-pill">{recent.length} registros</span>
        </div>

        <div className="k-table-wrap">
          <table className="k-table">
            <thead>
              <tr>
                <th>Pedido</th>
                <th>Cliente</th>
                <th>Vendedor</th>
                <th>Pagamento</th>
                <th>Data</th>
                <th style={{ textAlign: "right" }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {recent.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <div className="k-empty">Sem vendas recentes no momento.</div>
                  </td>
                </tr>
              ) : (
                recent.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <span className="t-label-md t-ink">#{order.id}</span>{" "}
                      <span className="t-muted">{order.title || ""}</span>
                    </td>
                    <td>{order.cliente || "—"}</td>
                    <td>{order.seller_name || "—"}</td>
                    <td>
                      <span className={`k-pill ${statusTone(order.status_pagamento)}`}>
                        {order.status_pagamento || order.forma_pagamento || "—"}
                      </span>
                    </td>
                    <td className="t-muted num">{fmtDateTime(order.created_at)}</td>
                    <td className="num-cell">{fmtBRL(order.valor_total)}</td>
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