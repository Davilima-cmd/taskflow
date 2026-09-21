import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../services/api";

/**
 * Configurações & Integrações — layout fiel a frontend_html_reference · Image 13
 * (Hub de Integrações: KPIs, painéis de preferências e conexões).
 *
 * Correções aplicadas em relação à versão anterior:
 *  · todas as chamadas usam o serviço `api` (axios com token JWT), em vez de
 *    fetch('/api/...') sem cabeçalho Authorization (retornava 401);
 *  · classes Tailwind fantasma substituídas pelo design system Kinetic.
 */

const SETTINGS_KEY = "taskflow_settings";

const DEFAULT_SETTINGS = {
  storeName: "RED'ELICIAS",
  autoRefreshInterval: "30",
  enableSoundNotifications: true,
  enableOrderAlerts: true,
  defaultKanbanColumn: "Pendente",
};

const productPrice = (product) => Number(product?.price ?? product?.valor ?? 0);

export default function Settings() {
  // --- Preferências locais (persistidas em localStorage) ---
  const [settings, setSettings] = useState(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });
  const [savedSuccess, setSavedSuccess] = useState(false);

  // --- Catálogo (dados reais) ---
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastSyncOk, setLastSyncOk] = useState(null);
  const [lastSyncAt, setLastSyncAt] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // --- Formulário de produto ---
  const [prodName, setProdName] = useState("");
  const [prodDescription, setProdDescription] = useState("");
  const [prodPrice, setProdPrice] = useState("");
  const [prodCascas, setProdCascas] = useState("1");
  const [prodImage, setProdImage] = useState(null);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [productsRes, categoriesRes] = await Promise.all([
        api.get("/catalogo"),
        api.get("/catalogo/categories").catch(() => ({ data: [] })),
      ]);
      setProducts(Array.isArray(productsRes.data) ? productsRes.data : []);
      setCategories(Array.isArray(categoriesRes.data) ? categoriesRes.data : []);
      setLastSyncOk(true);
    } catch (err) {
      setError(err.response?.data?.error || "Não foi possível sincronizar o catálogo.");
      setLastSyncOk(false);
    } finally {
      setLastSyncAt(new Date());
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const saveSettings = (event) => {
    event.preventDefault();
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
      setSavedSuccess(true);
      window.setTimeout(() => setSavedSuccess(false), 3000);
    } catch {
      setError("Não foi possível salvar as preferências neste navegador.");
    }
  };

  const openCreateModal = () => {
    setEditingProduct(null);
    setProdName("");
    setProdDescription("");
    setProdPrice("");
    setProdCascas("1");
    setProdImage(null);
    setModalOpen(true);
  };

  const openEditModal = (product) => {
    setEditingProduct(product);
    setProdName(product?.name || "");
    setProdDescription(product?.description || "");
    setProdPrice(String(productPrice(product)));
    setProdCascas(product?.cascas ? String(product.cascas) : "1");
    setProdImage(null);
    setModalOpen(true);
  };

  const handleSaveProduct = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    setError("");

    const formData = new FormData();
    formData.append("name", prodName.trim());
    formData.append("description", prodDescription.trim());
    formData.append("price", prodPrice);
    formData.append("cascas", prodCascas);
    if (prodImage) formData.append("image", prodImage);

    try {
      if (editingProduct) {
        await api.put(`/catalogo/${editingProduct.id}`, formData);
      } else {
        await api.post("/catalogo", formData);
      }
      setModalOpen(false);
      await loadCatalog();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao salvar o produto.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteProduct = async (product) => {
    if (!window.confirm(`Tem certeza que deseja excluir o produto "${product?.name}"?`)) return;

    try {
      await api.delete(`/catalogo/${product.id}`);
      await loadCatalog();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao excluir o produto.");
    }
  };

  const stats = useMemo(
    () => ({
      products: products.length,
      categories: categories.length,
      totalValue: products.reduce((acc, product) => acc + productPrice(product), 0),
    }),
    [products, categories],
  );

  return (
    <div className="k-page">
      <div className="k-page-head">
        <div>
          <div className="crumb">
            <i />
            Módulo Central • Integrador
          </div>
          <h1>Configurações &amp; Integrações</h1>
          <p>Preferências operacionais, conexão com o catálogo e superfície de API.</p>
        </div>

        <div className="k-page-actions">
          <button type="button" className="k-btn surface" onClick={loadCatalog} disabled={loading}>
            <span className="ms ms-18">sync</span>
            Sincronizar catálogo
          </button>
          <button type="button" className="k-btn primary" onClick={openCreateModal}>
            <span className="ms ms-18">add</span>
            Novo Produto
          </button>
        </div>
      </div>

      {savedSuccess && (
        <div className="k-notice success">
          <span className="ms ms-18">check_circle</span>
          Preferências salvas com sucesso.
        </div>
      )}

      {error && (
        <div className="k-notice danger">
          <span className="ms ms-18">warning</span>
          {error}
        </div>
      )}

      <div className="k-grid-kpi">
        <div className="k-kpi obsidian">
          <div className="k-kpi-top">
            <span className="k-kpi-label">
              <span className="k-kpi-dot pulse" style={{ width: 8, height: 8 }} />
              Conexão com a API
            </span>
            <span className="ms k-kpi-icon">sensors</span>
          </div>
          <div>
            <div className="k-kpi-value" style={{ fontSize: 22, lineHeight: "30px" }}>
              {lastSyncOk === null ? "Verificando..." : lastSyncOk ? "Operacional" : "Falha na conexão"}
            </div>
            <div className="k-kpi-sub">
              Base configurada: {import.meta.env.VITE_API_URL || "/api (proxy local)"}
            </div>
          </div>
          <div className="k-kpi-foot">
            <span>
              {lastSyncAt
                ? `Última verificação às ${lastSyncAt.toLocaleTimeString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}`
                : "Aguardando verificação"}
            </span>
            <span className={`k-pill ${lastSyncOk ? "success" : "warn"}`}>
              {lastSyncOk ? "Online" : lastSyncOk === null ? "..." : "Offline"}
            </span>
          </div>
          <span className="k-kpi-watermark" />
        </div>

        <div className="k-kpi amber">
          <div className="k-kpi-top">
            <span className="k-kpi-label">
              <span className="k-kpi-dot" style={{ width: 8, height: 8 }} />
              Produtos sincronizados
            </span>
            <span className="ms k-kpi-icon">inventory_2</span>
          </div>
          <div>
            <div className="k-kpi-value">{stats.products}</div>
            <div className="k-kpi-sub">Itens vindos de /api/catalogo</div>
          </div>
          <div className="k-kpi-foot">
            <span>Catálogo da unidade</span>
            <span className="k-pill obsidian">{stats.categories} categorias</span>
          </div>
          <span className="k-kpi-watermark" />
        </div>

        <div className="k-kpi">
          <div className="k-kpi-top">
            <span className="k-kpi-label">
              <span className="k-kpi-dot" style={{ width: 8, height: 8 }} />
              Autoatualização
            </span>
            <span className="ms k-kpi-icon">autorenew</span>
          </div>
          <div>
            <div className="k-kpi-value">
              {settings.autoRefreshInterval}
              <small>s</small>
            </div>
            <div className="k-kpi-sub">Intervalo configurado para recarga das telas</div>
          </div>
          <div className="k-kpi-foot">
            <span>Preferência local</span>
            <span className="k-pill">Navegador</span>
          </div>
        </div>

        <div className="k-kpi">
          <div className="k-kpi-top">
            <span className="k-kpi-label">
              <span className="k-kpi-dot" style={{ width: 8, height: 8 }} />
              Alertas de pedido
            </span>
            <span className="ms k-kpi-icon">notifications_active</span>
          </div>
          <div>
            <div className="k-kpi-value" style={{ fontSize: 26, lineHeight: "34px" }}>
              {settings.enableOrderAlerts ? "Ativos" : "Inativos"}
            </div>
            <div className="k-kpi-sub">
              Som {settings.enableSoundNotifications ? "habilitado" : "desabilitado"} para novos pedidos
            </div>
          </div>
          <div className="k-kpi-foot">
            <span>Coluna padrão: {settings.defaultKanbanColumn}</span>
            <span className={`k-pill ${settings.enableOrderAlerts ? "success" : ""}`}>
              {settings.enableOrderAlerts ? "Ligado" : "Desligado"}
            </span>
          </div>
        </div>
      </div>
      {/* Preferências operacionais */}
      <div className="k-grid-2">
        <form className="k-panel" onSubmit={saveSettings}>
          <div className="k-panel-head">
            <h2>Identificação da unidade</h2>
            <span className="ms k-kpi-icon">storefront</span>
          </div>

          <div className="k-field" style={{ marginBottom: 0 }}>
            <label htmlFor="store-name">Nome do estabelecimento</label>
            <input
              id="store-name"
              type="text"
              value={settings.storeName}
              onChange={(event) =>
                setSettings((prev) => ({ ...prev, storeName: event.target.value }))
              }
            />
          </div>

          <div className="k-field" style={{ marginBottom: 0 }}>
            <label htmlFor="auto-refresh">Intervalo de autoatualização (segundos)</label>
            <input
              id="auto-refresh"
              type="number"
              min="5"
              max="600"
              value={settings.autoRefreshInterval}
              onChange={(event) =>
                setSettings((prev) => ({ ...prev, autoRefreshInterval: event.target.value }))
              }
            />
          </div>

          <div className="k-field" style={{ marginBottom: 0 }}>
            <label htmlFor="default-column">Coluna padrão do kanban</label>
            <input
              id="default-column"
              type="text"
              value={settings.defaultKanbanColumn}
              onChange={(event) =>
                setSettings((prev) => ({ ...prev, defaultKanbanColumn: event.target.value }))
              }
            />
          </div>

          <div className="k-row" style={{ justifyContent: "flex-end", marginTop: 6 }}>
            <button type="submit" className="k-btn primary">
              <span className="ms ms-18">save</span>
              Salvar preferências
            </button>
          </div>
        </form>

        <div className="k-panel">
          <div className="k-panel-head">
            <h2>Notificações da operação</h2>
            <span className="ms k-kpi-icon">notifications</span>
          </div>

          <label className="k-switch" htmlFor="sound-notifications">
            <span>
              <strong>Alerta sonoro</strong>
              <small>Toca um som quando um novo pedido entra no quadro.</small>
            </span>
            <input
              id="sound-notifications"
              type="checkbox"
              checked={settings.enableSoundNotifications}
              onChange={(event) =>
                setSettings((prev) => ({
                  ...prev,
                  enableSoundNotifications: event.target.checked,
                }))
              }
            />
          </label>

          <label className="k-switch" htmlFor="order-alerts">
            <span>
              <strong>Alertas de pedido</strong>
              <small>Exibe avisos visuais para pedidos pendentes há muito tempo.</small>
            </span>
            <input
              id="order-alerts"
              type="checkbox"
              checked={settings.enableOrderAlerts}
              onChange={(event) =>
                setSettings((prev) => ({ ...prev, enableOrderAlerts: event.target.checked }))
              }
            />
          </label>

          <div className="k-host-info">
            <span className="k-dot" />
            <span className="t-body-sm t-muted">
              Preferências salvas apenas neste navegador (localStorage). Não alteram dados do servidor.
            </span>
          </div>
        </div>
      </div>
      {/* Catálogo sincronizado */}
      <div className="k-panel" style={{ padding: 0, overflow: "hidden" }}>
        <div className="k-panel-head" style={{ padding: "18px 20px 0" }}>
          <h2>Catálogo sincronizado</h2>
          <span className="k-pill">{loading ? "Sincronizando..." : `${stats.products} produtos`}</span>
        </div>

        <div className="k-table-wrap">
          <table className="k-table">
            <thead>
              <tr>
                <th>Produto</th>
                <th>Cascas</th>
                <th style={{ textAlign: "right" }}>Preço</th>
                <th style={{ textAlign: "right" }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {products.length === 0 ? (
                <tr>
                  <td colSpan={4}>
                    <div className="k-empty">
                      {loading ? "Carregando catálogo..." : "Nenhum produto cadastrado no momento."}
                    </div>
                  </td>
                </tr>
              ) : (
                products.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <div className="t-label-md t-ink">{product.name || "Produto sem nome"}</div>
                      <div className="t-body-sm t-muted">
                        {product.description
                          ? String(product.description).slice(0, 70)
                          : `Código #${product.id}`}
                      </div>
                    </td>
                    <td className="t-muted">{product.cascas ? `${product.cascas} casca(s)` : "—"}</td>
                    <td className="num-cell">
                      {productPrice(product).toLocaleString("pt-BR", {
                        style: "currency",
                        currency: "BRL",
                      })}
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <div className="k-row" style={{ justifyContent: "flex-end", gap: 6 }}>
                        <button
                          type="button"
                          className="k-btn sm surface"
                          onClick={() => openEditModal(product)}
                        >
                          <span className="ms ms-16">edit</span>
                          Editar
                        </button>
                        <button
                          type="button"
                          className="k-btn sm danger"
                          onClick={() => handleDeleteProduct(product)}
                          title="Excluir produto"
                        >
                          <span className="ms ms-16">delete</span>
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
      {modalOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setModalOpen(false)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label={editingProduct ? "Editar produto" : "Novo produto"}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="k-row between" style={{ marginBottom: 16 }}>
              <h2>{editingProduct ? "Editar produto" : "Novo produto"}</h2>
              <button
                type="button"
                className="k-icon-btn"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar"
              >
                <span className="ms ms-18">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveProduct}>
              <div className="k-field">
                <label htmlFor="prod-name">Nome do produto</label>
                <input
                  id="prod-name"
                  type="text"
                  required
                  placeholder="Ex: Ovo Kinder Bueno"
                  value={prodName}
                  onChange={(event) => setProdName(event.target.value)}
                />
              </div>

              <div className="k-row" style={{ gap: 12, alignItems: "flex-start" }}>
                <div className="k-field k-fill">
                  <label htmlFor="prod-price">Preço (R$)</label>
                  <input
                    id="prod-price"
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    placeholder="0,00"
                    value={prodPrice}
                    onChange={(event) => setProdPrice(event.target.value)}
                  />
                </div>

                <div className="k-field k-fill">
                  <label htmlFor="prod-cascas">Qtd. de cascas</label>
                  <select
                    id="prod-cascas"
                    value={prodCascas}
                    onChange={(event) => setProdCascas(event.target.value)}
                  >
                    <option value="1">1 casca</option>
                    <option value="2">2 cascas</option>
                  </select>
                </div>
              </div>

              <div className="k-field">
                <label htmlFor="prod-description">Descrição</label>
                <textarea
                  id="prod-description"
                  placeholder="Ingredientes ou observações..."
                  value={prodDescription}
                  onChange={(event) => setProdDescription(event.target.value)}
                />
              </div>

              <div className="k-field">
                <label htmlFor="prod-image">
                  Foto do produto {editingProduct && "(opcional se não for alterar)"}
                </label>
                <input
                  id="prod-image"
                  type="file"
                  accept="image/png, image/jpeg, image/jpg, image/webp"
                  onChange={(event) => setProdImage(event.target.files?.[0] || null)}
                />
              </div>

              <div className="k-row" style={{ justifyContent: "flex-end", marginTop: 8 }}>
                <button
                  type="button"
                  className="k-btn ghost"
                  onClick={() => setModalOpen(false)}
                  disabled={isSubmitting}
                >
                  Cancelar
                </button>
                <button type="submit" className="k-btn primary" disabled={isSubmitting}>
                  <span className="ms ms-18">save</span>
                  {isSubmitting ? "Salvando..." : "Salvar produto"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}