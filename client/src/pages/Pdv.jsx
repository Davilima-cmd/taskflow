import { useCallback, useEffect, useState } from "react";
import api from "../services/api";

export default function Pdv() {
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [sellers, setSellers] = useState([]);
  const [summary, setSummary] = useState(null);
  const [cart, setCart] = useState([]);
  const [customerName, setCustomerName] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [sellerId, setSellerId] = useState("");
  const [sellerName, setSellerName] = useState("");
  const [loading, setLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [message, setMessage] = useState(null);

  const fetchCatalog = useCallback(async () => {
    try {
      const [p, c, s, sum] = await Promise.all([
        api.get("/pdv/products"),
        api.get("/pdv/customers"),
        api.get("/pdv/sellers"),
        api.get("/pdv/summary"),
      ]);
      setProducts(Array.isArray(p.data) ? p.data : []);
      setCustomers(Array.isArray(c.data) ? c.data : []);
      setSellers(Array.isArray(s.data) ? s.data : []);
      setSummary(sum.data || null);
    } catch (err) {
      console.error("Erro ao carregar catálogo PDV:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  const addToCart = (product) => {
    setCart((prev) => {
      const exists = prev.some((i) => i.product_id === product.id);
      if (exists) {
        return prev.map((i) =>
          i.product_id === product.id ? { ...i, quantity: i.quantity + 1 } : i,
        );
      }
      return [
        ...prev,
        {
          product_id: product.id,
          name: product.name,
          quantity: 1,
          price: product.price || 0,
        },
      ];
    });
  };

  const changeQty = (productId, quantity) => {
    const qty = Math.max(0, Number.parseInt(quantity, 10) || 0);
    if (qty === 0) {
      setCart((prev) => prev.filter((i) => i.product_id !== productId));
    } else {
      setCart((prev) =>
        prev.map((i) =>
          i.product_id === productId ? { ...i, quantity: qty } : i,
        ),
      );
    }
  };

  const clearCart = () => setCart([]);

  const subtotal = cart.reduce(
    (acc, i) => acc + (Number(i.price) || 0) * i.quantity,
    0,
  );
  const totalItems = cart.reduce((acc, i) => acc + i.quantity, 0);

  const checkout = async (paymentMethod = "") => {
    if (!cart.length) return;
    setCheckoutLoading(true);
    setMessage(null);
    try {
      const payload = {
        items: cart.map((i) => ({
          product_id: i.product_id,
          quantity: i.quantity,
          price: Number(i.price) || 0,
        })),
        customer_name: customerName || "Cliente Balcão",
        customer_id: customerId || null,
        seller_id: sellerId || null,
        seller_name: sellerName || "",
        forma_pagamento: paymentMethod || "Dinheiro",
        status_pagamento: "Pago",
        description: "Venda PDV",
      };
      const order = await api.post("/pdv/orders", payload);
      setCart([]);
      setCustomerName("");
      setCustomerId("");
      setMessage({
        type: "success",
        text: `Venda #${order.data?.id} registrada.`,
      });
      await fetchCatalog();
    } catch (err) {
      setMessage({
        type: "error",
        text: err.response?.data?.error || "Erro ao fechar venda.",
      });
    } finally {
      setCheckoutLoading(false);
    }
  };

  if (loading) {
    return (
      <div
        style={{ padding: 24, textAlign: "center", color: "var(--ink-soft)" }}
      >
        Carregando PDV...
      </div>
    );
  }

  return (
    <div style={{ padding: "12px 14px 40px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
          marginBottom: 10,
          flexWrap: "wrap",
        }}
      >
        <div>
          <h1 style={{ fontSize: "18px", margin: 0 }}>
            🧾 PDV — Ponto de Venda
          </h1>
          <p
            style={{
              margin: "2px 0 0",
              color: "var(--ink-soft)",
              fontSize: "12px",
            }}
          >
            Epreleiças ERP • Caixa rápido
          </p>
        </div>
        {summary && (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <div
              style={{
                background: "var(--glass)",
                border: "1px solid var(--glass-border)",
                borderRadius: 8,
                padding: "6px 10px",
                textAlign: "center",
                minWidth: 80,
              }}
            >
              <div style={{ fontSize: "10px", color: "var(--ink-soft)" }}>
                Vendas hoje
              </div>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: "14px",
                  color: "var(--accent)",
                }}
              >
                R${" "}
                {Number(summary.total || 0).toLocaleString("pt-BR", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </div>
            </div>
            <div
              style={{
                background: "var(--glass)",
                border: "1px solid var(--glass-border)",
                borderRadius: 8,
                padding: "6px 10px",
                textAlign: "center",
                minWidth: 80,
              }}
            >
              <div style={{ fontSize: "10px", color: "var(--ink-soft)" }}>
                Pedidos
              </div>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: "14px",
                  color: "var(--ink)",
                }}
              >
                {summary.count || 0}
              </div>
            </div>
          </div>
        )}
      </div>

      {message && (
        <div
          style={{
            padding: "10px 12px",
            marginBottom: 10,
            borderRadius: 8,
            fontSize: "13px",
            background:
              message.type === "success"
                ? "rgba(16,185,129,0.15)"
                : "rgba(239,68,68,0.15)",
            border:
              "1px solid " +
              (message.type === "success"
                ? "rgba(16,185,129,0.3)"
                : "var(--k-danger-soft)"),
            color: message.type === "success" ? "#34d399" : "var(--k-danger-soft-ink)",
          }}
        >
          {message.text}
        </div>
      )}

      <div
        style={{
          background: "var(--glass)",
          border: "1px solid var(--glass-border)",
          borderRadius: 10,
          padding: 12,
        }}
      >
        <h2
          style={{
            fontSize: "13px",
            margin: "0 0 8px",
            color: "var(--ink-soft)",
          }}
        >
          Cliente
        </h2>
        <input
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
          placeholder="Nome do cliente (opcional)"
          style={{
            width: "100%",
            padding: "8px 10px",
            borderRadius: 8,
            border: "1px solid var(--glass-border)",
            background: "var(--k-panel-low)",
            color: "var(--ink)",
            fontSize: "13px",
            marginBottom: 6,
            boxSizing: "border-box",
          }}
        />
        <select
          value={customerId}
          onChange={(e) => setCustomerId(e.target.value)}
          style={{
            width: "100%",
            padding: "8px 10px",
            borderRadius: 8,
            border: "1px solid var(--glass-border)",
            background: "var(--k-panel-low)",
            color: "var(--ink)",
            fontSize: "13px",
            boxSizing: "border-box",
          }}
        >
          <option value="">— Selecionar cliente —</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <h2
          style={{
            fontSize: "13px",
            margin: "12px 0 8px",
            color: "var(--ink-soft)",
          }}
        >
          Vendedor
        </h2>
        <select
          value={sellerId}
          onChange={(e) => {
            setSellerId(e.target.value);
            const s = sellers.find((x) => x.id === e.target.value);
            setSellerName(s ? s.name : "");
          }}
          style={{
            width: "100%",
            padding: "8px 10px",
            borderRadius: 8,
            border: "1px solid var(--glass-border)",
            background: "var(--k-panel-low)",
            color: "var(--ink)",
            fontSize: "13px",
            boxSizing: "border-box",
          }}
        >
          <option value="">— Sem vendedor —</option>
          {sellers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: 14,
        }}
      >
        <div
          style={{
            background: "var(--glass)",
            border: "1px solid var(--glass-border)",
            borderRadius: 10,
            padding: 10,
          }}
        >
          <h2
            style={{
              fontSize: "13px",
              margin: "0 0 8px",
              color: "var(--ink-soft)",
            }}
          >
            Produtos
          </h2>
          <div style={{ maxHeight: "calc(100vh - 320px)", overflowY: "auto" }}>
            {products.length === 0 ? (
              <div
                style={{
                  color: "var(--ink-soft)",
                  fontSize: "12px",
                  padding: 8,
                }}
              >
                Sem produtos.
              </div>
            ) : (
              products.map((p) => (
                <button
                  key={p.id}
                  onClick={() => addToCart(p)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: "1px solid var(--glass-border)",
                    background: "var(--k-panel-low)",
                    color: "var(--ink)",
                    cursor: "pointer",
                    textAlign: "left",
                    marginBottom: 6,
                    fontSize: "13px",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>{p.name}</div>
                    {p.category && (
                      <div
                        style={{ fontSize: "10px", color: "var(--ink-soft)" }}
                      >
                        {p.category}
                      </div>
                    )}
                  </div>
                  <div
                    style={{
                      fontWeight: 700,
                      color: "var(--accent)",
                      fontSize: "13px",
                    }}
                  >
                    R${" "}
                    {Number(p.price || 0).toLocaleString("pt-BR", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        <div
          style={{
            background: "var(--glass)",
            border: "1px solid var(--glass-border)",
            borderRadius: 10,
            padding: 12,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 8,
            }}
          >
            <h2
              style={{ fontSize: "13px", margin: 0, color: "var(--ink-soft)" }}
            >
              Carrinho
            </h2>
            {cart.length && (
              <button
                onClick={clearCart}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--ink-soft)",
                  cursor: "pointer",
                  fontSize: "11px",
                  textDecoration: "underline",
                }}
              >
                limpar
              </button>
            )}
          </div>
          {cart.length === 0 ? (
            <div style={{ color: "var(--ink-soft)", fontSize: "12px" }}>
              Nenhum produto adicionado.
            </div>
          ) : (
            <ul
              style={{
                listStyle: "none",
                margin: 0,
                padding: 0,
                maxHeight: "calc(100vh - 360px)",
                overflowY: "auto",
              }}
            >
              {cart.map((i) => (
                <li
                  key={i.product_id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "6px 0",
                    borderTop: "1px solid var(--glass-border)",
                    fontSize: "13px",
                  }}
                >
                  <input
                    type="number"
                    min="0"
                    value={i.quantity}
                    onChange={(e) => changeQty(i.product_id, e.target.value)}
                    style={{
                      width: 50,
                      padding: "2px 4px",
                      borderRadius: 6,
                      border: "1px solid var(--glass-border)",
                      background: "var(--k-panel-low)",
                      color: "var(--ink)",
                      fontSize: "12px",
                      textAlign: "center",
                    }}
                  />
                  <span style={{ flex: 1 }}>{i.name}</span>
                  <span style={{ fontWeight: 600, color: "var(--accent)" }}>
                    R${" "}
                    {Number(i.price * i.quantity).toLocaleString("pt-BR", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div
            style={{
              marginTop: 8,
              padding: "8px 10px",
              background: "var(--k-panel-low)",
              borderRadius: 8,
              fontSize: "14px",
            }}
          >
            Total:{" "}
            <strong style={{ color: "var(--accent)" }}>
              R${" "}
              {subtotal.toLocaleString("pt-BR", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </strong>{" "}
            • Itens: {totalItems}
          </div>
          <div
            style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}
          >
            {["Dinheiro", "PIX", "Cartão"].map((m) => (
              <button
                key={m}
                disabled={!cart.length || checkoutLoading}
                onClick={() => checkout(m)}
                style={{
                  flex: 1,
                  padding: "8px",
                  borderRadius: 8,
                  border: "none",
                  background: cart.length
                    ? "var(--accent)"
                    : "var(--glass-border)",
                  color: cart.length ? "#fff" : "var(--ink-soft)",
                  fontWeight: 600,
                  cursor:
                    cart.length && !checkoutLoading ? "pointer" : "not-allowed",
                  fontSize: "12px",
                }}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
