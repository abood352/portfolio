import { amount } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { toast } from '@pf/core/react/toast';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MenuItem, Restaurant } from '../api/types';
import { cart } from '../state/cart';
import { FoodArt } from './FoodArt';
import { flyToCart } from './fly';
import { Icon } from './Icon';
import { Button, Dialog, Qty } from './ui';
import s from './item.module.css';

/** Add-to-cart flow shared by the item sheet and quick-add buttons (handles the one-restaurant rule). */
export function useAddToCart(r: Restaurant) {
  const { t, l } = useI18n();
  const [pending, setPending] = useState<null | (() => void)>(null);
  const add = (line: Parameters<typeof cart.add>[1], from?: Element | null) => {
    const ok = cart.add({ id: r.id, slug: r.slug, name: r.name }, line);
    if (!ok) {
      setPending(() => () => {
        cart.add({ id: r.id, slug: r.slug, name: r.name }, line, true);
        flyToCart(from ?? null, r.colors[0]);
        toast(t('item.added'));
      });
      return false;
    }
    flyToCart(from ?? null, r.colors[0]);
    toast(t('item.added'));
    return true;
  };
  const confirm = (
    <Dialog open={!!pending} onClose={() => setPending(null)} title={t('item.replace.title')}>
      <p className={s.replaceBody}>{t('item.replace.body', { name: cart.get().restaurantName ? l(cart.get().restaurantName!) : '' })}</p>
      <div className={s.replaceActions}>
        <Button variant="ghost" onClick={() => setPending(null)}>
          {t('common.cancel')}
        </Button>
        <Button
          onClick={() => {
            pending?.();
            setPending(null);
          }}
        >
          {t('item.replace.ok')}
        </Button>
      </div>
    </Dialog>
  );
  return { add, confirm };
}

export function ItemSheet({ item, restaurant, onClose, onAdd }: { item: MenuItem | null; restaurant: Restaurant; onClose: () => void; onAdd: (line: Parameters<typeof cart.add>[1], from: Element | null) => boolean }) {
  const { t, l, lang } = useI18n();
  const [sel, setSel] = useState<Record<string, string[]>>({});
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const addRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!item) return;
    // required single-choice groups start on their first option, like every delivery app
    setSel(Object.fromEntries(item.groups.filter((g) => g.min === 1 && g.max === 1).map((g) => [g.id, [g.options[0].id]])));
    setQty(1);
    setNote('');
    setTried(false);
  }, [item]);

  const unit = useMemo(() => (item ? item.price + item.groups.reduce((s, g) => s + (sel[g.id] ?? []).reduce((a, oid) => a + (g.options.find((o) => o.id === oid)?.price ?? 0), 0), 0) : 0), [item, sel]);
  const missing = item?.groups.find((g) => (sel[g.id]?.length ?? 0) < g.min);

  const toggle = (gid: string, oid: string, max: number) =>
    setSel((cur) => {
      const now = cur[gid] ?? [];
      if (max === 1) return { ...cur, [gid]: [oid] };
      if (now.includes(oid)) return { ...cur, [gid]: now.filter((x) => x !== oid) };
      if (now.length >= max) return cur;
      return { ...cur, [gid]: [...now, oid] };
    });

  return (
    <Dialog open={!!item} onClose={onClose} title={item ? l(item.name) : ''}>
      {item && (
        <div className={s.sheet}>
          <div className={s.hero} style={{ background: `radial-gradient(120% 100% at 50% 0%, ${restaurant.colors[1]}, ${restaurant.colors[0]})` }}>
            <FoodArt kind={item.art} tint={restaurant.colors[0]} className={s.heroArt} />
          </div>
          <p className={s.desc}>{l(item.desc)}</p>
          {item.groups.map((g) => {
            const bad = tried && (sel[g.id]?.length ?? 0) < g.min;
            return (
              <fieldset key={g.id} className={s.group} data-bad={bad || undefined}>
                <legend>
                  <b>{l(g.name)}</b>
                  <small>{g.min > 0 ? t('item.required') : t('item.optional')} · {g.max === 1 ? t('item.chooseOne') : t('item.chooseUpTo', { n: g.max })}</small>
                </legend>
                {g.options.map((o) => {
                  const on = (sel[g.id] ?? []).includes(o.id);
                  return (
                    <label key={o.id} className={s.opt} data-on={on || undefined}>
                      <input type={g.max === 1 ? 'radio' : 'checkbox'} name={g.id} checked={on} onChange={() => toggle(g.id, o.id, g.max)} disabled={!on && g.max > 1 && (sel[g.id]?.length ?? 0) >= g.max} />
                      <span className={s.mark} aria-hidden="true">
                        {on && <Icon name="check" size={14} />}
                      </span>
                      <span className={s.optName}>{l(o.name)}</span>
                      {o.price > 0 && <span className={`${s.optPrice} num`}>+{amount(o.price, lang)}</span>}
                    </label>
                  );
                })}
              </fieldset>
            );
          })}
          <label className={s.note}>
            <span>{t('item.note')}</span>
            <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 120))} placeholder={t('item.notePlaceholder')} />
          </label>
          <div className={s.foot}>
            <Qty value={qty} onChange={(n) => setQty(Math.max(1, Math.min(20, n)))} max={20} />
            <Button
              ref={addRef}
              size="lg"
              className={s.add}
              disabled={!item.available}
              onClick={() => {
                if (missing) {
                  setTried(true);
                  toast(t('item.missing', { group: l(missing.name) }), { tone: 'err' });
                  return;
                }
                const ok = onAdd({ itemId: item.id, qty, selections: sel, note: note.trim() || undefined }, addRef.current);
                if (ok) onClose();
                else onClose();
              }}
            >
              {item.available ? t('item.add', { price: `${amount(unit * qty, lang)} ${t('common.sar')}` }) : t('r.soldOut')}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
