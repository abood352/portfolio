import { amount, date } from '@pf/core/format';
import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { getCached, invalidate, setCached, useQuery } from '@pf/core/react/query';
import { toast } from '@pf/core/react/toast';
import { useState } from 'react';
import { api } from '../../api/services';
import type { Coupon } from '../../api/types';
import { Icon } from '../../components/Icon';
import { Button, Dialog, ErrorState, Field, SelectField, Skeleton } from '../../components/ui';
import a from './admin.module.css';

type Draft = Omit<Coupon, 'id' | 'uses'>;
const blank: Draft = { code: '', type: 'percent', value: 10, minSubtotal: 0, label: { ar: '', en: '' }, active: true, maxUses: null, expiresAt: null };

export default function Coupons() {
  const { t, lang } = useI18n();
  const res = useQuery('admin:coupons', api.admin.coupons);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editId, setEditId] = useState<string | null>(null);

  const remove = async (c: Coupon) => {
    if (!confirm(t('admin.coupons.delete.confirm', { code: c.code }))) return;
    try {
      await api.admin.deleteCoupon(c.id);
      invalidate('admin:coupons');
      toast(t('admin.coupons.deleted'), { tone: 'info' });
    } catch {
      toast(t('error.generic'), { tone: 'err' });
    }
  };
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const toggle = async (c: Coupon) => {
    const prev = getCached<Coupon[]>('admin:coupons');
    setCached<Coupon[]>('admin:coupons', (old) => (old ?? []).map((x) => (x.id === c.id ? { ...x, active: !c.active } : x)));
    try {
      await api.admin.updateCoupon(c.id, { active: !c.active });
      toast(t('admin.coupons.toggled'), { tone: 'info' });
    } catch {
      if (prev) setCached('admin:coupons', () => prev);
      toast(t('error.generic'), { tone: 'err' });
    }
  };

  const valueLabel = (c: Coupon) => (c.type === 'percent' ? `${c.value}%` : c.type === 'fixed' ? `${amount(c.value, lang)} ${t('common.sar')}` : t('admin.coupons.type.shipping'));

  return (
    <>
      <header className={a.head}>
        <h1>{t('admin.coupons')}</h1>
        <Button size="sm" onClick={() => (setEditId(null), setDraft({ ...blank }), setErrors({}))}>
          <Icon name="plus" size={16} /> {t('admin.coupons.new')}
        </Button>
      </header>
      {res.status === 'error' && !res.data ? (
        <ErrorState error={res.error} onRetry={res.refetch} />
      ) : !res.data ? (
        <Skeleton h={220} r={12} />
      ) : (
        <div className={a.tableWrap}>
          <table className={a.table}>
            <thead>
              <tr>
                <th>{t('admin.coupons.form.code')}</th>
                <th>{t('admin.coupons.form.value')}</th>
                <th>{t('admin.coupons.col.min')}</th>
                <th>{t('admin.coupons.col.uses')}</th>
                <th>{t('admin.coupons.expires')}</th>
                <th>{t('admin.coupons.col.active')}</th>
                <th>
                  <span className="sr-only">{t('common.edit')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {res.data.map((c) => {
                const expired = c.expiresAt && new Date(c.expiresAt) < new Date();
                return (
                  <tr key={c.id} data-off={!c.active || expired || undefined}>
                    <td>
                      <code className={`ltr ${a.couponCode}`}>{c.code}</code>
                      <div className={a.cellSub}>{c.label[lang]}</div>
                    </td>
                    <td className="num">{valueLabel(c)}</td>
                    <td className="num">{c.minSubtotal ? `${amount(c.minSubtotal, lang)} ${t('common.sar')}` : t('admin.customers.never')}</td>
                    <td className="num">
                      {c.uses} / {c.maxUses ?? t('admin.coupons.unlimited')}
                    </td>
                    <td>{c.expiresAt ? date(c.expiresAt, lang) : t('admin.customers.never')}</td>
                    <td>
                      <label className={a.toggle}>
                        <input type="checkbox" checked={c.active} onChange={() => toggle(c)} aria-label={`${t('admin.coupons.col.active')} ${c.code}`} />
                        <span aria-hidden="true" />
                      </label>
                    </td>
                    <td>
                      <div className="coupon-actions">
                        <Button variant="quiet" size="sm" onClick={() => (setEditId(c.id), setDraft({ ...c }), setErrors({}))}>
                          <Icon name="edit" size={16} /> {t('common.edit')}
                        </Button>
                        <Button variant="quiet" size="sm" onClick={() => remove(c)}>
                          <Icon name="trash" size={16} /> {t('common.delete')}
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={!!draft} onClose={() => setDraft(null)} title={editId ? t('common.edit') : t('admin.coupons.new')}>
        {draft && (
          <form
            className={a.formGrid}
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setErrors({});
              try {
                const c = editId ? await api.admin.updateCoupon(editId, draft) : await api.admin.createCoupon(draft);
                invalidate('admin:coupons');
                toast(editId ? t('admin.coupons.saved') : t('admin.coupons.created', { code: c.code }));
                setDraft(null);
              } catch (err) {
                const ae = err as ApiError;
                if (ae.details) setErrors(Object.fromEntries(Object.entries(ae.details).map(([k, v]) => [k, t(`v.${v}`)])));
                else toast(t('error.generic'), { tone: 'err' });
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field label={t('admin.coupons.form.code')} value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} error={errors.code} disabled={!!editId} dir="ltr" placeholder="RAMADAN" />
            <SelectField label={t('admin.coupons.form.type')} value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as Coupon['type'] })}>
              <option value="percent">{t('admin.coupons.type.percent')}</option>
              <option value="fixed">{t('admin.coupons.type.fixed')}</option>
              <option value="shipping">{t('admin.coupons.type.shipping')}</option>
            </SelectField>
            {draft.type !== 'shipping' && <Field label={t('admin.coupons.form.value')} type="number" min={1} value={draft.value} onChange={(e) => setDraft({ ...draft, value: +e.target.value })} error={errors.value} />}
            <Field label={t('admin.coupons.form.min')} type="number" min={0} value={draft.minSubtotal} onChange={(e) => setDraft({ ...draft, minSubtotal: +e.target.value })} />
            <Field label={`${t('admin.coupons.form.max')} (${t('common.optional')})`} type="number" min={1} value={draft.maxUses ?? ''} onChange={(e) => setDraft({ ...draft, maxUses: e.target.value ? +e.target.value : null })} />
            <Field label={t('admin.coupons.form.labelAr')} value={draft.label.ar} onChange={(e) => setDraft({ ...draft, label: { ...draft.label, ar: e.target.value } })} />
            <Field label={t('admin.coupons.form.labelEn')} value={draft.label.en} onChange={(e) => setDraft({ ...draft, label: { ...draft.label, en: e.target.value } })} dir="ltr" />
            <div className={a.formActions}>
              <Button type="button" variant="quiet" onClick={() => setDraft(null)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" loading={busy} disabled={draft.code.length < 3}>
                {t('common.save')}
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </>
  );
}
