import { useState, useEffect, useCallback } from 'react';
import api from '../services/api';

const emptySeller = () => ({
  name: '',
  email: '',
  commission: '',
  phone: '',
  active: true,
});

export default function Vendedores() {
  const [sellers, setSellers] = useState([]);
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptySeller());
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState(null);

  const fetchAll = useCallback(async () => {
    try {
      const [{ data: list }, { data: bySeller }] = await Promise.all([
        api.get('/vendedores'),
        api.get('/vendedores/sales'),
      ]);
      setSellers(Array.isArray(list) ? list : []);
      setSales(Array.isArray(bySeller) ? bySeller : []);
    } catch (err) {
      console.error('Erro ao carregar vendedores:', err);
      setError('Não foi possível carregar a lista de vendedores.');
    } finally {
      setLoading(false);

    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const openForm = (seller = null) => {
    if (seller) {
      setEditing(seller.id);
      setForm({
        name: seller.name || '',
        email: seller.email || '',
        phone: seller.phone || '',
        commission: seller.commission ?? '',
        active: seller.active !== false,
      });
    } else {
      setEditing(null);
      setForm(emptySeller());
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: form.name,
        email: form.email,
        phone: form.phone,
        commission: form.commission,
        active: form.active,
      };
      if (editing) {
        await api.put(`/vendedores/${editing}`, payload);
      } else {
        await api.post('/vendedores', payload);
      }
      setForm(emptySeller());
      setEditing(null);
      await fetchAll();
    } catch (err) {
      setError(err.response?.data?.error || 'Erro ao salvar vendedor.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    if (!confirm('Deseja excluir este vendedor?')) return;
    try {
      await api.delete(`/vendedores/${id}`);
      await fetchAll();
    } catch (err) {
      setError(err.response?.data?.error || 'Erro ao excluir vendedor.');
    }
  };

  const submitLabel = () => {
    if (saving) return 'Salvando...';
    if (editing) return 'Atualizar';
    return 'Criar';
  };

  if (loading) {
    return (
      <div style={{ padding: 24, textAlign: 'center', color: 'var(--ink-soft)' }}>
        Carregando vendedores...
      </div>
    );
  }

  return (
    <div style={{ padding: '16px 20px 40px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: '20px', margin: 0 }}>👥 Vendedores</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--ink-soft)', fontSize: '13px' }}>
            Cadastro e vendas por vendedor
          </p>
        </div>
        <button type="button" onClick={() => openForm()} style={{ padding: '8px 14px', cursor: 'pointer' }}>
          + Novo Vendedor
        </button>
      </div>

      {error && (
        <div style={{ marginBottom: 16, padding: '10px 14px', background: 'rgba(239,68,68,0.1)', border: '1px solid var(--k-danger-soft)', borderRadius: 8, color: 'var(--k-danger-soft-ink)', fontSize: '13px' }}>
          {error}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        <div style={{ background: 'var(--glass)', border: '1px solid var(--glass-border)', borderRadius: 10, padding: 16 }}>
          <h2 style={{ fontSize: '14px', margin: '0 0 12px' }}>{editing ? 'Editar vendedor' : 'Novo vendedor'}</h2>
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input name="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder=" Nome completo" style={{ padding: '9px 10px', borderRadius: 8, border: '1px solid var(--glass-border)', background: 'var(--k-panel-low)', color: 'var(--ink)', fontSize: '13px' }} />
            <input name="email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder=" Email" style={{ padding: '9px 10px', borderRadius: 8, border: '1px solid var(--glass-border)', background: 'var(--k-panel-low)', color: 'var(--ink)', fontSize: '13px' }} />
            <input name="phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder=" Telefone (opcional)" style={{ padding: '9px 10px', borderRadius: 8, border: '1px solid var(--glass-border)', background: 'var(--k-panel-low)', color: 'var(--ink)', fontSize: '13px' }} />
            <input name="commission" type="number" min="0" step="0.01" value={form.commission} onChange={(e) => setForm({ ...form, commission: e.target.value })} placeholder=" Comissão (%)" style={{ padding: '9px 10px', borderRadius: 8, border: '1px solid var(--glass-border)', background: 'var(--k-panel-low)', color: 'var(--ink)', fontSize: '13px' }} />
            <button disabled={saving} type="submit" style={{ marginTop: 4, padding: '9px', borderRadius: 8, border: 'none', background: 'var(--accent)', color: '#fff', fontWeight: 600, cursor: saving ? 'wait' : 'pointer', fontSize: '13px' }}>{submitLabel()}</button>
          </form>
        </div>

        <div style={{ background: 'var(--glass)', border: '1px solid var(--glass-border)', borderRadius: 10, padding: 16, overflow: 'auto' }}>
          <h2 style={{ fontSize: '14px', margin: '0 0 12px' }}>Vendedores cadastrados</h2>
          {sellers.length === 0 ? <div style={{ color: 'var(--ink-soft)', fontSize: '13px' }}>Nenhum vendedor cadastrado.</div> : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {sellers.map((s) => (
                <li key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', borderTop: '1px solid var(--glass-border)' }}>
                  <span style={{ flex: 1, fontSize: '13px' }}>
                    <strong style={{ display: 'block', color: 'var(--ink)' }}>{s.name}</strong>
                    <span style={{ fontSize: '11px', color: 'var(--ink-soft)' }}>{s.email} {s.phone ? `• ${s.phone}` : ''}</span>
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" onClick={() => openForm(s)} style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid var(--glass-border)', background: 'var(--k-panel-low)', color: 'var(--ink-soft)', cursor: 'pointer', fontSize: '11px' }}>Editar</button>
                    <button type="button" onClick={() => remove(s.id)} style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid var(--k-danger-soft)', background: 'rgba(239,68,68,0.1)', color: 'var(--k-danger-soft-ink)', cursor: 'pointer', fontSize: '11px' }}>Excluir</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div style={{ background: 'var(--glass)', border: '1px solid var(--glass-border)', borderRadius: 10, padding: 16 }}>
          <h2 style={{ fontSize: '14px', margin: '0 0 12px' }}>Vendas por vendedor</h2>
          {sales.length === 0 ? <div style={{ color: 'var(--ink-soft)', fontSize: '13px' }}>Sem registros de vendas.</div> : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {sales.map((s) => (
                <li key={s.seller || s.seller_id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', borderTop: '1px solid var(--glass-border)' }}>
                  <span style={{ flex: 1, fontSize: '13px' }}>
                    <strong style={{ color: 'var(--ink)' }}>{s.seller || 'Sem vendedor'}</strong>
                    <span style={{ fontSize: '11px', color: 'var(--ink-soft)' }}> {s.total_orders || 0} pedidos</span>
                  </span>
                  <span style={{ fontWeight: 700, fontSize: '13px', color: 'var(--accent)' }}>R$ {Number(s.total || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
