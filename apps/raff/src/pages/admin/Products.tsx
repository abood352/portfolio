import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { setQuery, useLocation } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useState } from 'react';
import { api } from '../../api/services';
import type { ArtKind, Product, ProductInput } from '../../api/types';
import { Icon } from '../../components/Icon';
import { ProductArt } from '../../components/ProductArt';
import { Badge, Button, Dialog, EmptyState, ErrorState, Field, Money, Pagination, SelectField, Skeleton, ui } from '../../components/ui';
import { cart } from '../../state/cart';
import colors from '../../mock/data/colors.json';
import a from './admin.module.css';

const ARTS: ArtKind[] = ['vase', 'jar', 'mug', 'bowl', 'plate', 'basket', 'tray', 'cushion', 'rug', 'dallah', 'finjan', 'burner', 'candle', 'lantern'];
const CATS = ['pottery', 'palm', 'sadu', 'hospitality', 'scent', 'light'];

const blank = (): ProductInput => ({
  name: { ar: '', en: '' },
  blurb: { ar: '', en: '' },
  category: 'pottery',
  art: 'vase',
  price: 120,
  compareAt: null,
  status: 'draft',
  variants: [{ color: 'clay', stock: 10 }],
});

function ProductForm({ initial, id, onDone }: { initial: ProductInput; id?: string; onDone: () => void }) {
  const { t, lang } = useI18n();
  const [f, setF] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const hex = colors[f.variants[0]?.color as keyof typeof colors]?.hex ?? '#b4532c';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      if (id) await api.admin.updateProduct(id, f);
      else await api.admin.createProduct(f);
      toast(id ? t('admin.products.saved') : t('admin.products.created'));
      invalidate('admin:');
      invalidate('products:');
      invalidate('product:');
      onDone();
    } catch (err) {
      const ae = err as ApiError;
      if (ae.details) setErrors(Object.fromEntries(Object.entries(ae.details).map(([k, v]) => [k, t(`v.${v}`)])));
      else toast(t('error.generic'), { tone: 'err' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className={a.productForm} onSubmit={submit} noValidate>
      <div className={a.preview}>
        <span>{t('admin.products.form.preview')}</span>
        <ProductArt kind={f.art} color={hex} />
      </div>
      <div className={a.formGrid}>
        <Field label={t('admin.products.form.nameAr')} value={f.name.ar} onChange={(e) => setF({ ...f, name: { ...f.name, ar: e.target.value } })} error={errors['name.ar']} dir="rtl" />
        <Field label={t('admin.products.form.nameEn')} value={f.name.en} onChange={(e) => setF({ ...f, name: { ...f.name, en: e.target.value } })} error={errors['name.en']} dir="ltr" />
        <Field label={t('admin.products.form.blurbAr')} value={f.blurb.ar} onChange={(e) => setF({ ...f, blurb: { ...f.blurb, ar: e.target.value } })} dir="rtl" />
        <Field label={t('admin.products.form.blurbEn')} value={f.blurb.en} onChange={(e) => setF({ ...f, blurb: { ...f.blurb, en: e.target.value } })} dir="ltr" />
        <SelectField label={t('admin.products.form.category')} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} error={errors.category}>
          {CATS.map((c) => (
            <option key={c} value={c}>
              {t(`cat.${c}`)}
            </option>
          ))}
        </SelectField>
        <SelectField label={t('admin.products.form.art')} value={f.art} onChange={(e) => setF({ ...f, art: e.target.value as ArtKind })}>
          {ARTS.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </SelectField>
        <Field label={t('admin.products.form.price')} type="number" min={1} value={f.price} onChange={(e) => setF({ ...f, price: +e.target.value })} error={errors.price} />
        <Field
          label={`${t('admin.products.form.compareAt')} (${t('common.optional')})`}
          type="number"
          min={0}
          value={f.compareAt ?? ''}
          onChange={(e) => setF({ ...f, compareAt: e.target.value ? +e.target.value : null })}
          error={errors.compareAt}
        />
        <SelectField label={t('admin.products.form.status')} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as 'active' | 'draft' })}>
          <option value="active">{t('admin.products.status.active')}</option>
          <option value="draft">{t('admin.products.status.draft')}</option>
        </SelectField>
      </div>
      <fieldset className={a.variants}>
        <legend>{t('admin.products.form.variants')}</legend>
        {errors.variants && <p className={ui.fieldMsgError}>{errors.variants}</p>}
        {f.variants.map((v, i) => (
          <div key={i} className={a.variantRow}>
            <i style={{ background: colors[v.color as keyof typeof colors]?.hex }} />
            <select value={v.color} onChange={(e) => setF({ ...f, variants: f.variants.map((x, j) => (j === i ? { ...x, color: e.target.value } : x)) })} aria-label={t('shop.color')}>
              {Object.entries(colors).map(([cid, c]) => (
                <option key={cid} value={cid}>
                  {c.name[lang]}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              value={v.stock}
              onChange={(e) => setF({ ...f, variants: f.variants.map((x, j) => (j === i ? { ...x, stock: Math.max(0, Math.floor(+e.target.value)) } : x)) })}
              aria-label={t('admin.products.col.stock')}
            />
            <button type="button" className={ui.iconBtn} disabled={f.variants.length === 1} onClick={() => setF({ ...f, variants: f.variants.filter((_, j) => j !== i) })} aria-label={t('common.delete')}>
              <Icon name="trash" size={16} />
            </button>
          </div>
        ))}
        <Button type="button" variant="ghost" size="sm" onClick={() => setF({ ...f, variants: [...f.variants, { color: 'sand', stock: 5 }] })}>
          <Icon name="plus" size={16} /> {t('admin.products.form.addVariant')}
        </Button>
      </fieldset>
      <div className={a.formActions}>
        <Button type="button" variant="quiet" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" loading={busy}>
          {t('common.save')}
        </Button>
      </div>
    </form>
  );
}

const latinDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.');

/** one product per line: name, price, stock (tab or comma separated) */
function parseRows(text: string) {
  return text
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => {
      const parts = line.split(/\t|,|،/).map((x) => x.trim());
      const [name = '', price = '', stock = ''] = parts;
      const p = Number(latinDigits(price));
      const s = stock ? Number(latinDigits(stock)) : NaN;
      return { line, name, price: p, stock: s, ok: parts.length === 3 && !!name && p > 0 && Number.isInteger(s) && s >= 0 };
    });
}

function PasteImport({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [category, setCategory] = useState('pottery');
  const [busy, setBusy] = useState(false);
  const rows = parseRows(text);
  const good = rows.filter((r) => r.ok);

  const create = async () => {
    setBusy(true);
    const failed: string[] = [];
    for (const r of good) {
      try {
        await api.admin.createProduct({ ...blank(), category, name: { ar: r.name, en: r.name }, price: r.price, variants: [{ color: 'clay', stock: r.stock }] });
      } catch {
        failed.push(r.line);
      }
    }
    invalidate('admin:');
    setBusy(false);
    if (good.length > failed.length) toast(t('admin.paste.done', { n: good.length - failed.length }));
    if (failed.length) {
      // keep only what was not saved so a retry cannot duplicate
      setText(failed.join('\n'));
      toast(t('admin.paste.failed', { n: failed.length }), { tone: 'err' });
    } else onDone();
  };

  return (
    <div className="paste-import">
      <label>
        {t('admin.paste.label')}
        <textarea className={ui.textarea} rows={6} value={text} onChange={(e) => setText(e.target.value)} disabled={busy} />
      </label>
      <SelectField label={t('admin.products.form.category')} value={category} onChange={(e) => setCategory(e.target.value)}>
        {CATS.map((c) => (
          <option key={c} value={c}>
            {t(`cat.${c}`)}
          </option>
        ))}
      </SelectField>
      <ul className="paste-preview">
        {rows.map((r, i) => (
          <li key={i} data-bad={!r.ok || undefined}>
            {r.ok ? `${r.name} · ${r.price} ${t('common.sar')} · ${r.stock}` : `${t('admin.paste.bad')}: ${r.line}`}
          </li>
        ))}
      </ul>
      <Button onClick={create} loading={busy} disabled={!good.length}>
        {t('admin.paste.create', { n: good.length })}
      </Button>
    </div>
  );
}

export default function Products() {
  const { t, l } = useI18n();
  const { query } = useLocation();
  const page = Number(query.get('page')) || 1;
  const q = query.get('q') ?? '';
  const stock = query.get('stock') === 'low' ? 'low' : '';
  const [search, setSearch] = useState(q);
  const [editing, setEditing] = useState<{ id?: string; input: ProductInput } | null>(null);
  const [pasting, setPasting] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const res = useQuery(`admin:products:${q}:${stock}:${page}`, () => api.admin.products({ q, stock, page }));

  useEffect(() => {
    const timer = setTimeout(() => search !== q && setQuery({ q: search || null, page: null }), 300);
    return () => clearTimeout(timer);
  }, [search, q]);

  const remove = async (p: Product) => {
    // optimistic removal with a 6-second undo
    setHidden((h) => new Set(h).add(p.id));
    try {
      await api.admin.deleteProduct(p.id);
      toast(t('admin.products.deleted', { name: l(p.name) }), {
        tone: 'info',
        action: {
          label: t('common.undo'),
          run: async () => {
            await api.admin.restoreProduct(p.id);
            setHidden((h) => {
              const n = new Set(h);
              n.delete(p.id);
              return n;
            });
            invalidate('admin:');
            invalidate('products:');
          },
        },
      });
      invalidate('products:');
    } catch {
      setHidden((h) => {
        const n = new Set(h);
        n.delete(p.id);
        return n;
      });
      toast(t('error.generic'), { tone: 'err' });
    }
  };

  const wipe = async () => {
    if (!confirm(t('admin.wipe.confirm'))) return;
    try {
      await api.admin.clearSampleData();
      cart.clear();
      invalidate('');
      toast(t('admin.wipe.done'), { tone: 'info' });
    } catch {
      toast(t('error.generic'), { tone: 'err' });
    }
  };

  const items = res.data?.items.filter((p) => !hidden.has(p.id)) ?? [];

  return (
    <>
      <header className={a.head}>
        <h1>{t('admin.products')}</h1>
        <button type="button" className="text-link" onClick={() => setPasting(true)}>
          {t('admin.paste')}
        </button>
        <button type="button" className="text-link" onClick={wipe}>
          {t('admin.wipe')}
        </button>
        <Button size="sm" onClick={() => setEditing({ input: blank() })}>
          <Icon name="plus" size={16} /> {t('admin.products.new')}
        </Button>
      </header>
      <div className={a.toolbar}>
        <label className={a.search}>
          <Icon name="search" size={16} />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('admin.products.search')} aria-label={t('admin.products.search')} />
        </label>
        <label className={a.checkbox}>
          <input type="checkbox" checked={stock === 'low'} onChange={(e) => setQuery({ stock: e.target.checked ? 'low' : null, page: null })} /> {t('admin.products.lowOnly')}
        </label>
      </div>

      {res.status === 'error' && !res.data ? (
        <ErrorState error={res.error} onRetry={res.refetch} />
      ) : !res.data ? (
        <div className={a.stack}>
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} h={60} r={10} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState title={t('admin.products.empty')} />
      ) : (
        <>
          <div className={`${a.tableWrap} ${res.refreshing ? a.dim : ''}`}>
            <table className={a.table}>
              <thead>
                <tr>
                  <th>{t('admin.products.col.product')}</th>
                  <th>{t('admin.products.col.price')}</th>
                  <th>{t('admin.products.col.stock')}</th>
                  <th className={a.hideSm}>{t('admin.products.col.sold')}</th>
                  <th className={a.hideSm}>{t('admin.products.col.status')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items.map((p) => {
                  const total = p.variants.reduce((s, v) => s + v.stock, 0);
                  const low = p.variants.some((v) => v.stock <= 3);
                  return (
                    <tr key={p.id}>
                      <td>
                        <span className={a.productCell}>
                          <span className={a.thumb}>
                            <ProductArt kind={p.art} color={p.variants[0].hex} />
                          </span>
                          <span>
                            <span className={a.cellMain}>{l(p.name)}</span>
                            <small className={a.cellSub}>{t(`cat.${p.category}`)}</small>
                          </span>
                        </span>
                      </td>
                      <td>
                        <Money value={p.price} compare={p.compareAt} size="sm" />
                      </td>
                      <td>
                        <span className={a.stockCell}>
                          {p.variants.map((v) => (
                            <span key={v.id} title={l(v.name)} data-low={v.stock <= 3 || undefined} data-out={v.stock === 0 || undefined}>
                              <i style={{ background: v.hex }} />
                              <span className="num">{v.stock}</span>
                            </span>
                          ))}
                        </span>
                        {low && <span className="sr-only">{t('admin.lowStock')}</span>}
                        <small className={`${a.cellSub} num`}>Σ {total}</small>
                      </td>
                      <td className={`${a.hideSm} num`}>{p.sold}</td>
                      <td className={a.hideSm}>
                        <Badge tone={p.status === 'active' ? 'green' : 'neutral'}>{t(`admin.products.status.${p.status}`)}</Badge>
                      </td>
                      <td className={a.end}>
                        <span className={a.rowActions}>
                          <button
                            className={ui.iconBtn}
                            onClick={() =>
                              setEditing({
                                id: p.id,
                                input: { name: p.name, blurb: p.blurb, category: p.category, art: p.art, price: p.price, compareAt: p.compareAt, status: p.status, variants: p.variants.map((v) => ({ id: v.id, color: v.color, stock: v.stock })) },
                              })
                            }
                            aria-label={`${t('common.edit')} ${l(p.name)}`}
                          >
                            <Icon name="edit" size={17} />
                          </button>
                          <button className={ui.iconBtn} onClick={() => remove(p)} aria-label={`${t('common.delete')} ${l(p.name)}`}>
                            <Icon name="trash" size={17} />
                          </button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={res.data.page} pages={res.data.pages} onPage={(n) => setQuery({ page: n === 1 ? null : n })} />
        </>
      )}

      <Dialog open={pasting} onClose={() => setPasting(false)} title={t('admin.paste')}>
        <PasteImport onDone={() => setPasting(false)} />
      </Dialog>
      <Dialog open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? t('common.edit') : t('admin.products.new')} wide>
        {editing && <ProductForm initial={editing.input} id={editing.id} onDone={() => setEditing(null)} />}
      </Dialog>
    </>
  );
}
