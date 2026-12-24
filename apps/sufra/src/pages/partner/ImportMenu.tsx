import { amount } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate } from '@pf/core/react/query';
import { toast } from '@pf/core/react/toast';
import { useState } from 'react';
import { api } from '../../api/services';
import { Button } from '../../components/ui';
import { cart } from '../../state/cart';

type Row = { name: string; price: number; category: string };

/** "name, price, category" per line; accepts Arabic commas, tabs and Arabic digits. */
function parse(text: string, fallback: string) {
  const rows: Row[] = [];
  const bad: number[] = [];
  text.split('\n').forEach((line, i) => {
    if (!line.trim()) return;
    const latin = line.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/٫/g, '.');
    const [name = '', price = '', category = ''] = latin.split(/[،,\t]/).map((x) => x.trim());
    const value = Number(price);
    if (name && value > 0 && value < 1000) rows.push({ name, price: value, category: category || fallback });
    else bad.push(i + 1);
  });
  return { rows, bad };
}

export function ImportMenu() {
  const { t, lang } = useI18n();
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<ReturnType<typeof parse> | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<{ id: string }>, done: string) => {
    setBusy(true);
    try {
      const { id } = await fn();
      // a basket holding the replaced items can no longer be priced
      if (cart.get().restaurantId === id) cart.clear();
      invalidate('');
      setPreview(null);
      setText('');
      toast(done);
    } catch {
      toast(t('error.generic'), { tone: 'err' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="import-menu">
      <summary>{t('p.import.title')}</summary>
      <label>
        {t('p.import.name')}
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
      </label>
      <label>
        {t('p.import.lines')}
        <small>{t('p.import.hint')}</small>
        <textarea
          rows={6}
          value={text}
          placeholder={t('p.import.sample')}
          onChange={(e) => {
            setText(e.target.value);
            setPreview(null);
          }}
        />
      </label>
      <div className="import-actions">
        <Button size="sm" variant="outline" disabled={!text.trim()} onClick={() => setPreview(parse(text, t('p.import.defaultCat')))}>
          {t('p.import.preview')}
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => confirm(t('p.restoreConfirm')) && run(api.partner.restoreMenu, t('p.restored'))}>
          {t('p.restore')}
        </Button>
      </div>
      {preview && (
        <div className="import-preview">
          {preview.bad.map((n) => (
            <p key={n} role="alert">
              {t('p.import.bad', { n })}
            </p>
          ))}
          {preview.rows.length === 0 ? (
            <p>{t('p.import.none')}</p>
          ) : (
            <>
              <ul>
                {preview.rows.map((r, i) => (
                  <li key={i}>
                    {r.name} · {r.category} · <span className="num">{amount(r.price, lang)}</span> {t('common.sar')}
                  </li>
                ))}
              </ul>
              <Button size="sm" loading={busy} onClick={() => confirm(t('p.import.confirm')) && run(() => api.partner.importMenu({ name, items: preview.rows }), t('p.import.done'))}>
                {t('p.import.apply')} · {t('p.items', { n: preview.rows.length })}
              </Button>
            </>
          )}
        </div>
      )}
    </details>
  );
}
