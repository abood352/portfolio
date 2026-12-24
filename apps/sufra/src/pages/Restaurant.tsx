import { amount } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { usePageMeta } from '@pf/core/react/router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api/services';
import type { MenuItem, Restaurant as RestaurantT } from '../api/types';
import { toast } from '@pf/core/react/toast';
import { Icon } from '../components/Icon';
import { ItemSheet, useAddToCart } from '../components/ItemSheet';
import { MapView } from '../components/MapView';
import { FavButton, hourLabel } from '../components/RestaurantCard';
import { ErrorState, Skeleton } from '../components/ui';
import { toWhere, useWhere } from '../state/where';
import NotFound from './NotFound';
import p from './pages.module.css';

export default function Restaurant({ params }: { params: { slug: string } }) {
  const { t, l, lang } = useI18n();
  const w = useWhere();
  const res = useQuery(`restaurant:${params.slug}:${JSON.stringify(toWhere(w))}`, () => api.discover.restaurant(params.slug, toWhere(w)));
  const r = res.data;
  const [open, setOpen] = useState<MenuItem | null>(null);
  const [active, setActive] = useState<string>('');
  const tabs = useRef<HTMLDivElement>(null);
  usePageMeta(r ? l(r.name) : '', t('app.name'));

  const sections = useMemo(() => (r ? [{ id: 'popular', name: { ar: 'الأكثر طلباً', en: 'Most ordered' } }, ...r.categories] : []), [r]);

  // scroll-spy: the tab of the section under the sticky header lights up
  useEffect(() => {
    if (!r) return;
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActive(top.target.id.replace('sec-', ''));
      },
      { rootMargin: '-140px 0px -60% 0px' },
    );
    sections.forEach((s) => {
      const el = document.getElementById('sec-' + s.id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [r, sections]);
  useEffect(() => {
    tabs.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [active]);

  if (res.status === 'error' && res.error?.status === 404) return <NotFound />;
  if (res.status === 'error')
    return (
      <div className="container" style={{ paddingTop: 24 }}>
        <ErrorState error={res.error} onRetry={res.refetch} />
      </div>
    );
  if (!r)
    return (
      <div className="container" aria-busy="true" style={{ paddingTop: 16, display: 'grid', gap: 16 }}>
        <Skeleton w="50%" h={30} />
        <Skeleton h={120} />
        <Skeleton h={120} />
      </div>
    );

  return <RestaurantBody r={r} sections={sections} active={active} tabs={tabs} open={open} setOpen={setOpen} t={t} l={l} lang={lang} />;
}

function RestaurantBody({ r, sections, active, tabs, open, setOpen, t, l, lang }: { r: RestaurantT; sections: { id: string; name: { ar: string; en: string } }[]; active: string; tabs: React.RefObject<HTMLDivElement | null>; open: MenuItem | null; setOpen: (m: MenuItem | null) => void; t: ReturnType<typeof useI18n>['t']; l: ReturnType<typeof useI18n>['l']; lang: 'ar' | 'en' }) {
  const { add, confirm } = useAddToCart(r);
  const [info, setInfo] = useState(false);
  const jump = (id: string) => {
    const el = document.getElementById('sec-' + id);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 130, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const itemsOf = (id: string) => (id === 'popular' ? r.menu.filter((m) => m.popular) : r.menu.filter((m) => m.category === id));
  const quick = (m: MenuItem) => {
    if (m.groups.some((g) => g.min > 0)) return setOpen(m);
    add({ itemId: m.id, qty: 1, selections: {} });
  };

  return (
    <div className={p.restaurant}>
      <header className={`container ${p.rHead}`}>
        <div className={p.rTitle}>
          <h1>{l(r.name)}</h1>
          <p className={p.muted}>{l(r.tagline)}</p>
          <ul className={p.rFacts}>
            <li className="num">
              <b>{r.rating.toFixed(1)}</b> {t('r.reviews', { n: r.reviews })}
            </li>
            <li className="num">{t('common.minRange', { a: r.eta[0], b: r.eta[1] })}</li>
            <li className="num">{r.deliveryFee === 0 ? <b className={p.free}>{t('r.free')}</b> : t('r.fee', { fee: `${amount(r.deliveryFee, lang)} ${t('common.sar')}` })}</li>
            <li className="num">{t('r.min', { n: r.minOrder })}</li>
            <li>
              <button className={p.link} onClick={() => setInfo((v) => !v)} aria-expanded={info}>
                {t('r.info')}
              </button>
            </li>
          </ul>
        </div>
        <FavButton r={r} />
      </header>
      {info && (
        <div className={`container ${p.rInfo}`}>
          <MapView className={p.rInfoMap} label={l(r.name)} pins={[{ at: r.location, kind: 'restaurant' }]} focus={[r.location]} />
          <p>
            <b>{t('r.hours')}:</b> <span className="num">{hourLabel(r.hours[0], lang)} – {hourLabel(r.hours[1], lang)}</span> · <span className="num">{t('common.km', { n: r.distanceKm })}</span>
          </p>
        </div>
      )}
      {r.offer && (
        <p className={`container ${p.rOffer}`}> {l(r.offer)}
        </p>
      )}
      {!r.open && (
        <p className={`container ${p.rClosed}`} role="status"> {t('r.closedBanner', { when: r.opensAt !== null ? t('r.closedWhenOpens', { h: hourLabel(r.opensAt, lang) }) : t('r.closedLater') })}
        </p>
      )}

      <nav className={p.tabs} ref={tabs} aria-label={l(r.name)}>
        <div className="container">
          {sections.map((s) => (
            <button key={s.id} aria-current={active === s.id ? 'true' : undefined} onClick={() => jump(s.id)}>
              {l(s.name)}
            </button>
          ))}
        </div>
      </nav>

      <div className={`container ${p.menu}`}>
        {sections.map((s) => (
          <section key={s.id} id={'sec-' + s.id} className={p.menuSec} aria-labelledby={'h-' + s.id}>
            <h2 id={'h-' + s.id}>{l(s.name)}</h2>
            <div className={p.items}>
              {itemsOf(s.id).map((m) => (
                <article key={m.id} className={p.item} data-out={!m.available || undefined}>
                  <button className={p.itemOpen} onClick={() => setOpen(m)} aria-label={l(m.name)} disabled={!m.available} />
                  <div className={p.itemText}>
                    <div className={p.itemLine}>
                      <h3>{l(m.name)}</h3>
                      <span className="leader" aria-hidden="true" />
                      <b className="num">{m.available ? amount(m.price, lang) : t('r.soldOut')}</b>
                    </div>
                    <p>{l(m.desc)}</p>
                  </div>
                  {m.available && (
                    <button className={p.plus} onClick={() => quick(m)} aria-label={t('item.quick', { name: l(m.name) })} disabled={!r.open}>
                      <Icon name="plus" size={18} />
                    </button>
                  )}
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
      <ItemSheet item={open} onClose={() => setOpen(null)} onAdd={(line) => (r.open ? add(line) : (toast(t('cart.issue.CLOSED'), { tone: 'err' }), false))} />
      {confirm}
    </div>
  );
}
