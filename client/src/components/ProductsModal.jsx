import { useEffect, useMemo, useState } from "react";

/**
 * Modal de criação/edição de produto do Catálogo.
 * Envia multipart/form-data para /api/catalogo (POST/PUT aceitam campo "image"),
 * sempre pela instância api (JWT anexado pelo interceptor).
 * Visual: design system "Kinetic Enterprise" (tokens --k-*).
 */

const parsePrice = (value) => {
  if (value === undefined || value === null || value === "") return 0;
  if (typeof value === "number") return value;
  const cleaned = String(value).replace(/\./g, "").replace(",", ".").replace(/[^0-9.-]/g, "");
  const parsed = parseFloat(cleaned);
  return Number.isNaN(parsed) ? 0 : parsed;
};

// Tipos de produto (Passo 4) — mesma lista de
// server/modules/estoque/tiposProduto.js e da migration 007.
const TIPOS_PRODUTO = [
  { value: "produzido", label: "Produto produzido" },
  { value: "materia_prima", label: "Matéria-prima" },
  { value: "insumo", label: "Insumo" },
  { value: "mercadoria", label: "Mercadoria (revenda)" },
  { value: "outro", label: "Outro" },
];

export default function ProductsModal({ open, editing, categories = [], onClose, onSubmit }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState("");
  const [tipo, setTipo] = useState("produzido");
  const [newCategory, setNewCategory] = useState("");
  const [stock, setStock] = useState("0");
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setNewCategory("");
    setImageFile(null);
    if (editing) {
      setName(editing.name || editing.title || "");
      setDescription(editing.description || "");
      setPrice(editing.price ?? editing.valor ?? editing.preco ?? "");
      setCategory(editing.category || editing.categoria || "");
      setTipo(editing.tipo || "produzido");
      setStock(String(editing.stock_quantity ?? editing.estoque ?? 0));
      setImagePreview(editing.image || editing.image_url || editing.foto || "");
    } else {
      setName("");
      setDescription("");
      setPrice("");
      setCategory("");
      setTipo("produzido");
      setStock("0");
      setImagePreview("");
    }
  }, [open, editing]);

  const categoryOptions = useMemo(() => {
    const set = new Set(categories.map((c) => (c.name || c).toString()).filter(Boolean));
    return Array.from(set);
  }, [categories]);

  if (!open) return null;

  const onImageChange = (e) => {
    const file = e.target.files?.[0] || null;
    setImageFile(file);
    if (imagePreview && imagePreview.startsWith("blob:")) {
      URL.revokeObjectURL(imagePreview);
    }
    setImagePreview(file ? URL.createObjectURL(file) : "");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Informe o nome do produto.");
      return;
    }
    if (parsePrice(price) < 0) {
      setError("Preço inválido.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const body = new FormData();
      body.append("name", name.trim());
      body.append("description", description.trim());
      body.append("price", String(parsePrice(price)));
      body.append("tipo", tipo);
      const finalCategory = (newCategory.trim() || category.trim()).toString();
      if (finalCategory) body.append("category", finalCategory);
      body.append("stock_quantity", String(parseInt(stock, 10) || 0));
      if (imageFile) body.append("image", imageFile);
      await onSubmit(body); // Catálogo decide POST (novo) ou PUT (edição)
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao salvar o produto.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="k-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form className="k-modal" role="dialog" aria-modal="true" onSubmit={handleSubmit}>
        <div className="k-modal-head">
          <div>
            <h2>{editing ? "Editar produto" : "Novo produto"}</h2>
            <p className="t-muted" style={{ fontSize: 12, margin: "4px 0 0" }}>
              Os dados vão para o catálogo usado no PDV e no cardápio digital.
            </p>
          </div>
          <button type="button" className="k-icon-btn" onClick={onClose} aria-label="Fechar">
            <span className="ms ms-18">close</span>
          </button>
        </div>

        <div className="pm-grid">
          <div className="pm-media">
            {imagePreview ? (
              <img src={imagePreview} alt="Prévia do produto" />
            ) : (
              <span className="ms ms-24">image</span>
            )}
          </div>
          <div className="pm-fields">
            <label className="so-field">
              <span>Nome *</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Bolo de chocolate"
                required
              />
            </label>
            <label className="so-field">
              <span>Descrição</span>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Descrição curta exibida no cardápio"
              />
            </label>
            <div className="pm-row">
              <label className="so-field">
                <span>Preço (R$) *</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="0,00"
                  required
                />
              </label>
              <label className="so-field">
                <span>Estoque</span>
                <input
                  type="number"
                  min="0"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                />
              </label>
            </div>
          </div>
        </div>

        <div className="pm-row" style={{ marginTop: 12 }}>
          <label className="so-field">
            <span>Tipo *</span>
            <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {TIPOS_PRODUTO.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="so-field">
            <span>Categoria</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">Sem categoria</option>
              {categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="so-field">
            <span>Ou criar nova categoria</span>
            <input
              type="text"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="Ex.: Bolos"
            />
          </label>
        </div>

        <div className="so-field" style={{ marginTop: 12 }}>
          <span>Imagem do produto (PNG/JPEG/WEBP, até 5MB)</span>
          <div className="pm-upload">
            <input
              type="file"
              id="pm-image"
              accept="image/png,image/jpeg,image/jpg,image/webp"
              onChange={onImageChange}
            />
            <label className="k-btn surface" htmlFor="pm-image">
              <span className="ms ms-18">upload</span> Escolher imagem
            </label>
            {imageFile && <span className="t-muted">{imageFile.name}</span>}
          </div>
        </div>

        {error && (
          <div className="k-notice danger" style={{ marginTop: 12 }}>
            <span className="ms ms-18">warning</span> {error}
          </div>
        )}

        <div className="pm-actions">
          <button type="button" className="k-btn ghost" onClick={onClose} disabled={saving}>
            Cancelar
          </button>
          <button type="submit" className="k-btn primary" disabled={saving}>
            <span className="ms ms-18">save</span>
            {saving ? "Salvando..." : editing ? "Salvar alterações" : "Criar produto"}
          </button>
        </div>
      </form>
    </div>
  );
}
