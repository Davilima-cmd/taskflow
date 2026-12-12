import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import ProductsModal from '../components/ProductsModal';

/**
 * Catálogo de Produtos — layout fiel a frontend_html_reference · Image 9/5
 * (cabeçalho com KPIs, busca em pill, tabela com imagem, estoque e ações).
 * Dados reais de /api/catalogo e /api/catalogo/categories.
 */

const fmtBRL = (value) =>
  Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const productName = (product) => product.name || product.title || 'Produto sem nome';
const productPrice = (product) => Number(product.price ?? product.valor ?? product.preco ?? 0);
const productStock = (product) => Number(product.stock_quantity ?? product.estoque ?? 0);
const productCategory = (product) => product.category || product.categoria || 'Sem categoria';
const productImage = (product) => product.image || product.image_url || product.foto || '';

// Tipos de produto (Passo 4) — mesma lista de
// server/modules/estoque/tiposProduto.js e da migration 007.
const TIPO_LABEL = {
  produzido: 'Produzido',
  materia_prima: 'Matéria-prima',
  insumo: 'Insumo',
  mercadoria: 'Mercadoria',
  outro: 'Outro',
};
const productTipo = (product) => TIPO_LABEL[product.tipo] || product.tipo || '—';

export default function Catalogo() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState(null);

  const fetchCatalog = useCallback(async () => {
    setError('');
    try {
      const [pRes, cRes] = await Promise.all([
        api.get('/catalogo', { params: search ? { search } : {} }),
        api.get('/catalogo/categories').catch(() => ({ data: [] })),
      ]);
      setProducts(Array.isArray(pRes.data) ? pRes.data : []);
      setCategories(Array.isArray(cRes.data) ? cRes.data : []);
    } catch (err) {
      setError(err.response?.data?.error || 'Erro ao carregar o catálogo de produtos.');
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    let timer;
    if (search) {
      timer = setTimeout(fetchCatalog, 300);
    } else {
      fetchCatalog();
    }
    return () => clearTimeout(timer);
  }, [fetchCatalog, search]);

  const handleSubmit = async (data) => {
    try {
      if (editing) {
        await api.put(`/catalogo/${editing.id}`, data);
      } else {
        await api.post('/catalogo', data);
      }
      setShowCreate(false);
      setEditing(null);
      await fetchCatalog();
    } catch (err) {
      setError(err.response?.data?.error || 'Erro ao salvar o produto.');
      throw err;
    }
  };

  const confirmRemove = async (product) => {
    if (!window.confirm(`Excluir "${productName(product)}"?`)) return;
    try {
      await api.delete(`/catalogo/${product.id}`);
      await fetchCatalog();
    } catch (err) {
      setError(err.response?.data?.error || 'Erro ao excluir o produto.');
    }
  };

  const stats = useMemo(() => {
    const total = products.length;
    const withStock = products.filter((product) => productStock(product) > 0).length;
    const outOfStock = products.filter((product) => productStock(product) <= 0).length;
    const stockValue = products.reduce(
      (acc, product) => acc + productStock(product) * productPrice(product),
      0,
    );
    return { total, withStock, outOfStock, stockValue };
  }, [products]);

  return (
    <div className="k-page">
      <div className="k-page-head">
        <div>
          <div className="crumb">
            <i />
            Módulo 03 • Catálogo &amp; Insumos
          </div>
          <h1>Catálogo de Produtos</h1>
          <p>Produtos e serviços comercializados na operação, com preço e estoque.</p>
        </div>

        <div className="k-page-actions">
          <button type="button" className="k-btn surface" onClick={fetchCatalog} disabled={loading}>
            <span className="ms ms-18">refresh</span>
            Atualizar
          </button>

          <button
            type="button"
            className="k-btn primary"
            onClick={() => {
              setEditing(null);
              setShowCreate(true);
            }}
          >
            <span className="ms ms-18">add_box</span>
            Novo Produto
          </button>
        </div>
      </div>

      {error && (
        <div className="k-notice danger">
          <span className="ms ms-18">warning</span>
          {error}
        </div>
      )}

      <div className="k-toolbar">
        <div className="k-toolbar-group">
          <div className="k-search" style={{ display: 'flex' }}>
            <span className="ms ms-18">search</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar produto por nome ou categoria..."
              aria-label="Buscar produto"
            />
          </div>

          <span className="k-chip">
            <span className="k-dot accent" />
            {products.length} item(ns) listado(s)
          </span>
        </div>

        {categories.length > 0 && (
          <div className="k-toolbar-group">
            <span className="k-pill">{categories.length} categorias cadastradas</span>
          </div>
        )}
      </div>
      <div className="k-grid-kpi">
        <div className="k-kpi obsidian">
          <div className="k-kpi-top">
            <span className="k-kpi-label">
              <span className="k-kpi-dot" style={{ width: 8, height: 8 }} />
              Total de produtos
            </span>
            <span className="ms k-kpi-icon">inventory</span>
          </div>
          <div>
            <div className="k-kpi-value">{stats.total}</div>
            <div className="k-kpi-sub">Itens ativos no catálogo da unidade</div>
          </div>
          <div className="k-kpi-foot">
            <span>Catálogo</span>
            <span className="k-pill">{categories.length} categorias</span>
          </div>
          <span className="k-kpi-watermark" />
        </div>

        <div className="k-kpi amber">
          <div className="k-kpi-top">
            <span className="k-kpi-label">
              <span className="k-kpi-dot" style={{ width: 8, height: 8 }} />
              Valor em estoque
            </span>
            <span className="ms k-kpi-icon">payments</span>
          </div>
          <div>
            <div className="k-kpi-value">{fmtBRL(stats.stockValue)}</div>
            <div className="k-kpi-sub">Preço de venda × quantidade disponível</div>
          </div>
          <div className="k-kpi-foot">
            <span>Inventário estimado</span>
            <span className="k-pill obsidian">Posição atual</span>
          </div>
          <span className="k-kpi-watermark" />
        </div>

        <div className="k-kpi">
          <div className="k-kpi-top">
            <span className="k-kpi-label">
              <span className="k-kpi-dot" style={{ width: 8, height: 8 }} />
              Com estoque
            </span>
            <span className="ms k-kpi-icon">check_circle</span>
          </div>
          <div>
            <div className="k-kpi-value">{stats.withStock}</div>
            <div className="k-kpi-sub">Produtos prontos para venda</div>
          </div>
          <div className="k-kpi-foot">
            <span>Disponibilidade</span>
            <span className="k-pill success">
              {stats.total > 0 ? `${Math.round((stats.withStock / stats.total) * 100)}%` : '0%'}
            </span>
          </div>
        </div>

        <div className="k-kpi">
          <div className="k-kpi-top">
            <span className="k-kpi-label">
              <span className="k-kpi-dot" style={{ width: 8, height: 8 }} />
              Esgotados
            </span>
            <span className="ms k-kpi-icon">production_quantity_limits</span>
          </div>
          <div>
            <div className="k-kpi-value">{stats.outOfStock}</div>
            <div className="k-kpi-sub">Produtos sem saldo em estoque</div>
          </div>
          <div className="k-kpi-foot">
            <span>Reposição</span>
            <span className={`k-pill ${stats.outOfStock > 0 ? 'danger' : 'success'}`}>
              {stats.outOfStock > 0 ? 'Verificar' : 'Tudo ok'}
            </span>
          </div>
        </div>
      </div>
      <div className="k-panel" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="k-panel-head" style={{ padding: '18px 20px 0' }}>
          <h2>Produtos cadastrados</h2>
          <span className="k-pill">Preço e estoque em tempo real</span>
        </div>

        {loading ? (
          <div className="k-empty">Carregando catálogo...</div>
        ) : (
          <div className="k-table-wrap">
            <table className="k-table">
              <thead>
                <tr>
                  <th>Produto</th>
                  <th>Categoria</th>
                  <th>Tipo</th>
                  <th>Estoque</th>
                  <th style={{ textAlign: 'right' }}>Preço</th>
                  <th style={{ textAlign: 'right' }}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {products.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <div className="k-empty">Nenhum produto encontrado.</div>
                    </td>
                  </tr>
                ) : (
                  products.map((product) => {
                    const img = productImage(product);
                    const stock = productStock(product);

                    return (
                      <tr key={product.id}>
                        <td>
                          <div className="k-row" style={{ gap: 12 }}>
                            <span className="k-thumb">
                              {img ? (
                                <img
                                  src={img}
                                  alt={productName(product)}
                                  onError={(event) => {
                                    event.currentTarget.style.display = 'none';
                                  }}
                                />
                              ) : (
                                <span className="ms ms-18">inventory_2</span>
                              )}
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div className="t-label-md t-ink">{productName(product)}</div>
                              <div className="t-body-sm t-muted">
                                {product.description
                                  ? String(product.description).slice(0, 60)
                                  : `Código #${product.id}`}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="t-muted">{productCategory(product)}</td>
                        <td className="t-muted">{productTipo(product)}</td>
                        <td>
                          <span className={`k-pill ${stock > 0 ? 'success' : 'danger'}`}>
                            {stock > 0 ? `${stock} un` : 'Esgotado'}
                          </span>
                        </td>
                        <td className="num-cell">{fmtBRL(productPrice(product))}</td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="k-row" style={{ justifyContent: 'flex-end', gap: 6 }}>
                            <button
                              type="button"
                              className="k-btn sm surface"
                              onClick={() => {
                                setEditing(product);
                                setShowCreate(true);
                              }}
                            >
                              <span className="ms ms-16">edit</span>
                              Editar
                            </button>
                            <button
                              type="button"
                              className="k-btn sm danger"
                              onClick={() => confirmRemove(product)}
                              title="Excluir produto"
                            >
                              <span className="ms ms-16">delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {showCreate && (
        <ProductsModal
          open={showCreate}
          editing={editing}
          categories={categories}
          onClose={() => {
            setShowCreate(false);
            setEditing(null);
          }}
          onSubmit={handleSubmit}
        />
      )}
    </div>
  );
}