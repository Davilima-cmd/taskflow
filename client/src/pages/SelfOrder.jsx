import { useCallback, useEffect, useMemo, useState } from "react";

/**
 * Autoatendimento público (rota /pedir) — fluxo do cliente final, sem login.
 * Fonte de dados real: GET /api/public/self-order (loja, PIX, catálogo),
 * POST /api/public/self-order (pedido) e POST /api/public/self-order/payment
 * (comprovante). Visual: design system "Kinetic Enterprise" (tokens --k-*).
 */

const fmtBRL = (value) =>
  Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const EMPTY_CUSTOMER = { name: "", phone: "", notes: "" };

export default function SelfOrder() {
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [cart, setCart] = useState([]);
  const [customer, setCustomer] = useState(EMPTY_CUSTOMER);
  const [paymentMethod, setPaymentMethod] = useState("PIX");
  const [submitting, setSubmitting] = useState(false);
  const [placed, setPlaced] = useState(null); // { order_id, total }
  const [receiptFile, setReceiptFile] = useState(null);
  const [receiptState, setReceiptState] = useState("idle"); // idle | uploading | sent | error
  const [receiptMsg, setReceiptMsg] = useState("");

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/public/self-order");
      if (!res.ok) throw new Error("Falha ao carregar a loja.");
      const data = await res.json();
      setConfig(data || {});
    } catch (err) {
      setError(err.message || "Não foi possível carregar o catálogo. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const products = useMemo(
    () => (Array.isArray(config?.products) ? config.products : []),
    [config],
  );

  const categories = useMemo(() => {
    const set = new Set(
      products.map((p) => (p.category || p.categoria || "").trim()).filter(Boolean),
    );
    return Array.from(set);
  }, [products]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter((p) => {
      const name = (p.name || "").toLowerCase();
      const cat = (p.category || p.categoria || "").trim();
      return (!term || name.includes(term)) && (!category || cat === category);
    });
  }, [products, search, category]);

  const subtotal = useMemo(
    () => cart.reduce((acc, i) => acc + Number(i.price) * i.quantity, 0),
    [cart],
  );

  const addToCart = (product) => {
    setCart((prev) => {
      const found = prev.find((i) => i.product_id === product.id);
      if (found) {
        return prev.map((i) =>
          i.product_id === product.id ? { ...i, quantity: i.quantity + 1 } : i,
        );
      }
      return [
        ...prev,
        {
          product_id: product.id,
          name: product.name,
          price: Number(product.price) || 0,
          quantity: 1,
        },
      ];
    });
  };

  const changeQty = (productId, delta) => {
    setCart((prev) =>
      prev
        .map((i) =>
          i.product_id === productId ? { ...i, quantity: i.quantity + delta } : i,
        )
        .filter((i) => i.quantity > 0),
    );
  };

  const submitOrder = async (e) => {
    e.preventDefault();
    if (!cart.length) return;
    if (!customer.name.trim()) {
      setReceiptMsg("Informe seu nome para continuar.");
      return;
    }
    setSubmitting(true);
    setReceiptMsg("");
    try {
      const res = await fetch("/api/public/self-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((i) => ({
            product_id: i.product_id,
            name: i.name,
            quantity: i.quantity,
            price: i.price,
          })),
          customer_name: customer.name.trim(),
          phone: customer.phone.trim(),
          notes: customer.notes.trim(),
          payment_method: paymentMethod,
        }),
      });
      if (!res.ok) throw new Error("Não foi possível registrar o pedido.");
      const data = await res.json();
      setPlaced({ order_id: data?.order_id ?? null, total: data?.total ?? subtotal });
      setCart([]);
    } catch (err) {
      setReceiptMsg(err.message || "Erro ao enviar o pedido. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  };

  const onReceiptChange = (e) => {
    setReceiptFile(e.target.files?.[0] || null);
    setReceiptMsg("");
  };

  const sendReceipt = async () => {
    if (!receiptFile || !placed?.order_id) return;
    setReceiptState("uploading");
    setReceiptMsg("");
    try {
      const body = new FormData();
      body.append("image", receiptFile);
      body.append("order_id", String(placed.order_id));
      body.append("customer_name", customer.name.trim());
      if (config?.company_id) body.append("company_id", String(config.company_id));
      const res = await fetch("/api/public/self-order/payment", {
        method: "POST",
        body,
      });
      if (!res.ok) throw new Error("Falha no envio do comprovante.");
      setReceiptState("sent");
      setReceiptMsg("Comprovante recebido! Aguarde a validação da loja.");
    } catch (err) {
      setReceiptState("error");
      setReceiptMsg(err.message || "Erro ao enviar o comprovante.");
    }
  };

  const resetAll = () => {
    setPlaced(null);
    setReceiptFile(null);
    setReceiptState("idle");
    setReceiptMsg("");
    setCustomer(EMPTY_CUSTOMER);
  };

  /* ---------------------------------------------------------------------- */

  if (loading) {
    return (
      <div className="so-page">
        <div className="k-loading-inline">
          <span className="k-spinner" style={{ marginRight: 10 }} />
          Carregando a loja...
        </div>
      </div>
    );
  }

  if (error && !config) {
    return (
      <div className="so-page">
        <div className="so-shell">
          <div className="k-notice danger">
            <span className="ms ms-18">warning</span> {error}
          </div>
          <button type="button" className="k-btn primary" onClick={loadConfig}>
            <span className="ms ms-18">refresh</span> Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  const storeName = config?.store || "Loja";

  return (
    <div className="so-page">
      <header className="so-topbar">
        <div className="so-brand">
          <span className="so-brand-mark">
            <span className="ms ms-18">storefront</span>
          </span>
          <div className="so-brand-text">
            <strong>{storeName}</strong>
            <span>Cardápio digital · Autoatendimento</span>
          </div>
        </div>
        <span className="k-pill warn">
          <span className="k-dot" /> Atendimento sem fila
        </span>
      </header>

      <div className="so-shell">
        {placed ? (
          <section className="so-done k-card">
            <div className="so-done-head">
              <span className="so-done-check">
                <span className="ms ms-24">check_circle</span>
              </span>
              <div>
                <h1>Pedido enviado!</h1>
                <p>
                  Pedido <strong>#{placed.order_id ?? "—"}</strong> · Total{" "}
                  <strong>{fmtBRL(placed.total)}</strong>
                </p>
              </div>
            </div>

            <div className="so-instructions">
              <span className="ms ms-18">info</span>
              <p>
                {config?.instructions ||
                  "Realize o pagamento e aguarde a confirmação da loja."}
              </p>
            </div>

            {config?.pix_qr && (
              <div className="so-pix">
                <span className="so-pix-title">
                  <span className="ms ms-18">qr_code_2</span> PIX da loja
                </span>
                <img src={config.pix_qr} alt="QR Code PIX" />
              </div>
            )}

            {receiptState !== "sent" ? (
              <div className="so-receipt">
                <h2>Enviar comprovante de pagamento</h2>
                <p className="so-receipt-hint">
                  Anexe a foto do comprovante (PIX/transferência) para agilizar
                  a aprovação.
                </p>
                <div className="so-receipt-row">
                  <input
                    type="file"
                    id="so-receipt-file"
                    accept="image/*"
                    onChange={onReceiptChange}
                  />
                  <label className="k-btn surface" htmlFor="so-receipt-file">
                    <span className="ms ms-18">attach_file</span> Escolher arquivo
                  </label>
                  <button
                    type="button"
                    className="k-btn primary"
                    disabled={!receiptFile || receiptState === "uploading"}
                    onClick={sendReceipt}
                  >
                    <span className="ms ms-18">send</span>
                    {receiptState === "uploading" ? "Enviando..." : "Enviar comprovante"}
                  </button>
                </div>
                {receiptFile && (
                  <p className="so-receipt-file">
                    <span className="ms ms-18">image</span> {receiptFile.name}
                  </p>
                )}
              </div>
            ) : (
              <div className="k-notice success">
                <span className="ms ms-18">task_alt</span> {receiptMsg}
              </div>
            )}

            {receiptState === "error" && receiptMsg && (
              <div className="k-notice danger">
                <span className="ms ms-18">warning</span> {receiptMsg}
              </div>
            )}

            <button
              type="button"
              className="k-btn ghost so-done-reset"
              onClick={resetAll}
            >
              <span className="ms ms-18">restart_alt</span> Fazer novo pedido
            </button>
          </section>
        ) : (
          /* --------------------------- Fluxo do pedido --------------------------- */
          <div className="so-grid">
            <section className="so-catalog">
              <div className="so-catalog-head">
                <h1>Monte seu pedido</h1>
                <div className="k-search so-search">
                  <span className="ms ms-18">search</span>
                  <input
                    type="search"
                    placeholder="Buscar no cardápio..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>

              {categories.length > 0 && (
                <div className="so-cats">
                  <button
                    type="button"
                    className={`k-pill ${category === "" ? "obsidian" : ""}`}
                    onClick={() => setCategory("")}
                  >
                    Tudo
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`k-pill ${category === cat ? "obsidian" : ""}`}
                      onClick={() => setCategory(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}

              {filtered.length === 0 ? (
                <div className="k-empty">
                  <span className="ms ms-24">search_off</span>
                  Nenhum produto encontrado.
                </div>
              ) : (
                <div className="so-products">
                  {filtered.map((p) => (
                    <article key={p.id} className="so-product">
                      <div className="so-product-media">
                        {p.image_url ? (
                          <img
                            src={p.image_url}
                            alt={p.name}
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                          />
                        ) : (
                          <span className="ms ms-24">cake</span>
                        )}
                      </div>
                      <div className="so-product-body">
                        <strong>{p.name}</strong>
                        {p.description && <p>{p.description}</p>}
                        <div className="so-product-foot">
                          <span className="so-price">{fmtBRL(p.price)}</span>
                          <button
                            type="button"
                            className="k-btn primary sm"
                            onClick={() => addToCart(p)}
                          >
                            <span className="ms ms-18">add_shopping_cart</span> Adicionar
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
            <aside className="so-cart k-card">
              <h2 className="so-cart-title">
                <span className="ms ms-18">shopping_bag</span> Seu pedido
              </h2>

              {cart.length === 0 ? (
                <div className="k-empty sm">
                  <span className="ms ms-24">shopping_cart</span>
                  Nenhum item adicionado ainda.
                </div>
              ) : (
                <ul className="so-items">
                  {cart.map((i) => (
                    <li key={i.product_id} className="so-item">
                      <div className="so-item-info">
                        <strong>{i.name}</strong>
                        <span>{fmtBRL(i.price)} un.</span>
                      </div>
                      <div className="so-qty">
                        <button
                          type="button"
                          onClick={() => changeQty(i.product_id, -1)}
                          aria-label="Diminuir"
                        >
                          −
                        </button>
                        <span>{i.quantity}</span>
                        <button
                          type="button"
                          onClick={() => changeQty(i.product_id, 1)}
                          aria-label="Aumentar"
                        >
                          +
                        </button>
                      </div>
                      <span className="so-item-total">
                        {fmtBRL(i.price * i.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <form className="so-form" onSubmit={submitOrder}>
                <label className="so-field">
                  <span>Seu nome *</span>
                  <input
                    type="text"
                    required
                    placeholder="Ex.: Maria Silva"
                    value={customer.name}
                    onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
                  />
                </label>
                <label className="so-field">
                  <span>WhatsApp / telefone</span>
                  <input
                    type="tel"
                    placeholder="(00) 00000-0000"
                    value={customer.phone}
                    onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                  />
                </label>
                <label className="so-field">
                  <span>Observações</span>
                  <textarea
                    rows={2}
                    placeholder="Ex.: sem cobertura, entregar às 15h..."
                    value={customer.notes}
                    onChange={(e) => setCustomer({ ...customer, notes: e.target.value })}
                  />
                </label>

                <div className="so-field">
                  <span>Forma de pagamento</span>
                  <div className="so-pay">
                    {["PIX", "Transferência", "Cartão na entrega"].map((m) => (
                      <button
                        key={m}
                        type="button"
                        className={`k-pill ${paymentMethod === m ? "warn" : ""}`}
                        onClick={() => setPaymentMethod(m)}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="so-total">
                  <span>Total</span>
                  <strong>{fmtBRL(subtotal)}</strong>
                </div>

                {receiptMsg && !placed && (
                  <div className="k-notice danger">
                    <span className="ms ms-18">warning</span> {receiptMsg}
                  </div>
                )}

                <button
                  type="submit"
                  className="k-btn primary lg block"
                  disabled={!cart.length || submitting}
                >
                  <span className="ms ms-18">shopping_cart_checkout</span>
                  {submitting ? "Enviando pedido..." : "Enviar pedido"}
                </button>
              </form>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
