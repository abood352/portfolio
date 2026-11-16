import { amount, date, number, time } from '@pf/core/format';
import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { getCached, invalidate, setCached, useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { useTheme } from '@pf/core/react/theme';
import { toast } from '@pf/core/react/toast';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { api } from '../../api/services';
import type { MenuItem, Order, OrderStatus, Page } from '../../api/types';
import { FoodArt, Logo } from '../../components/FoodArt';
import { Icon, type IconName } from '../../components/Icon';
import { Badge, Button, EmptyState, ErrorState, Money, Pagination, Skeleton } from '../../components/ui';
import { session, useUser } from '../../state/session';
import s from './partner.module.css';

const SECTIONS: [string, IconName][] = [
  ['board', 'board'],
  ['menu', 'grid'],
  ['stats', 'chart'],
  ['history', 'receipt'],
];
const COLS: { id: string; statuses: OrderStatus[] }[] = [
  { id: 'new', statuses: ['placed'] },
  { id: 'preparing', statuses: ['accepted', 'preparing'] },
  { id: 'ready', statuses: ['ready'] },
  { id: 'out', statuses: ['picked_up'] },
];

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** Two-tone kitchen chime via WebAudio (no audio file to download). */
function chime() {
  try {
    const ctx = new AudioContext();
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + i * 0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.18 + 0.35);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.18);
      o.stop(ctx.currentTime + i * 0.18 + 0.4);
    });
    setTimeout(() => ctx.close(), 1200);
  } catch {
    /* audio blocked until the user interacts — fine */
  }
}

function OrderCard({ o, now, onChange }: { o: Order; now: number; onChange: (next: Order | null, optimistic?: OrderStatus) => void }) {
  const { t, l, lang } = useI18n();
  const [prep, setPrep] = useState(o.prepMinutes);
  const [reason, setReason] = useState<'busy' | 'closing' | 'item_unavailable'>('busy');
  const [busy, setBusy] = useState<string | null>(null);
  const placedAt = Date.parse(o.timeline.placed!);
  const elapsed = Math.max(0, Math.floor(((now - placedAt) * o.speed) / 60000));
  const autoIn = Math.max(0, Math.ceil((placedAt + 60_000 - now) / 1000));
  const readyAt = o.timeline.preparing ? Date.parse(o.timeline.preparing) + (o.prepMinutes * 60000) / o.speed : 0;
  const left = Math.ceil(((readyAt - now) * o.speed) / 60000);
  const act = async (name: string, fn: () => Promise<Order>, optimistic: OrderStatus) => {
    setBusy(name);
    onChange(null, optimistic);
    try {
      onChange(await fn());
    } catch (e) {
      toast(`${t('error.generic')} (${(e as ApiError).code})`, { tone: 'err' });
      onChange(null);
    } finally {
      setBusy(null);
    }
  };

  return (
    <article className={s.order} data-status={o.status} style={{ '--prog': o.status === 'preparing' ? Math.min(1, 1 - (readyAt - now) / ((o.prepMinutes * 60000) / o.speed)) : 0 } as CSSProperties}>
      <header>
        <b className="num ltr">#{o.number.slice(-5)}</b>
        <span className={`${s.muted} num`}>{t('p.elapsed', { n: elapsed })}</span>
        <Badge tone={o.payment.method === 'cash' ? 'warn' : 'green'}>{o.payment.method === 'cash' ? t('p.cash') : t('p.paid')}</Badge>
      </header>
      <ul className={s.lines}>
        {o.lines.map((x) => (
          <li key={x.key}>
            <b className="num">{x.qty}×</b>
            <span>
              {l(x.name)}
              {x.optionNames.length > 0 && <small>{x.optionNames.map(l).join('، ')}</small>}
              {x.note && <small className={s.note}>“{x.note}”</small>}
            </span>
          </li>
        ))}
      </ul>
      <footer>
        <Money value={o.totals.subtotal - o.totals.discount} size="sm" />
        <small className={s.muted}>
          {o.address.district} · {time(o.createdAt, lang)}
        </small>
      </footer>
      {o.status === 'placed' && (
        <div className={s.actions}>
          <label className={s.prep}>
            <span>{t('p.prepTime')}</span>
            <select value={prep} onChange={(e) => setPrep(+e.target.value)}>
              {[...new Set([10, 15, 20, 25, 30, 40, o.prepMinutes])].sort((a, b) => a - b).map((n) => (
                <option key={n} value={n}>
                  {t('common.min', { n })}
                </option>
              ))}
            </select>
          </label>
          <Button size="sm" loading={busy === 'accept'} disabled={!!busy} onClick={() => act('accept', () => api.partner.accept(o.id, prep), 'preparing')}>
            <Icon name="check" size={16} /> {t('p.accept')}
          </Button>
          <div className={s.rejectRow}>
            <select value={reason} onChange={(e) => setReason(e.target.value as typeof reason)} aria-label={t('p.rejectReason')}>
              {(['busy', 'closing', 'item_unavailable'] as const).map((r) => (
                <option key={r} value={r}>
                  {t(`track.reason.${r}`)}
                </option>
              ))}
            </select>
            <Button size="sm" variant="danger" loading={busy === 'reject'} disabled={!!busy} onClick={() => act('reject', () => api.partner.reject(o.id, reason), 'rejected')}>
              {t('p.reject')}
            </Button>
          </div>
          <small className={`${s.auto} num`}>{t('p.autoAccept', { n: autoIn })}</small>
        </div>
      )}
      {(o.status === 'preparing' || o.status === 'accepted') && (
        <div className={s.actions}>
          <span className={`${s.timer} num`} data-late={left < 0 || undefined}>
            <Icon name="clock" size={15} /> {left >= 0 ? t('p.dueIn', { n: left }) : t('p.overdue', { n: -left })}
          </span>
          <Button size="sm" loading={busy === 'ready'} disabled={!!busy} onClick={() => act('ready', () => api.partner.ready(o.id), 'ready')}>
            <Icon name="bell" size={16} /> {t('p.ready')}
          </Button>
        </div>
      )}
      {(o.status === 'ready' || o.status === 'picked_up') && o.courier && (
        <p className={s.courier}>
          <Icon name="bike" size={16} /> {t('p.courierArriving', { name: o.courier.name })} · <span className="num">{o.courier.plate}</span>
        </p>
      )}
      {o.status === 'picked_up' && <span className={s.muted}>{date(o.etaAt, lang, { hour: 'numeric', minute: '2-digit' })}</span>}
    </article>
  );
}

function Board() {
  const { t } = useI18n();
  const now = useNow();
  const key = 'partner:orders:active';
  const res = useQuery(key, () => api.partner.orders('active'), { refetchMs: 3000, staleMs: 0 });
  const [sound, setSound] = useState(true);
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!res.data) return;
    const fresh = res.data.items.filter((o) => o.status === 'placed');
    if (seen.current) {
      const incoming = fresh.filter((o) => !seen.current!.has(o.id));
      if (incoming.length) {
        if (sound) chime();
        toast(t('p.newOrder', { number: incoming[0].number }), { tone: 'info' });
      }
    }
    seen.current = new Set(res.data.items.map((o) => o.id));
  }, [res.data, sound, t]);

  const onChange = (o: Order, next: Order | null, optimistic?: OrderStatus) => {
    // optimistic: move the card between columns before the API answers
    if (optimistic) setCached<Page<Order>>(key, (old) => (old ? { ...old, items: old.items.map((x) => (x.id === o.id ? { ...x, status: optimistic } : x)) } : old!));
    if (next) {
      setCached<Page<Order>>(key, (old) => (old ? { ...old, items: old.items.map((x) => (x.id === next.id ? next : x)) } : old!));
      toast(next.status === 'rejected' ? t('p.rejected') : next.status === 'ready' ? t('p.markedReady') : t('p.accepted', { number: next.number }));
      invalidate('partner:stats');
    }
    if (!next && !optimistic) invalidate(key);
  };

  if (res.status === 'error' && !res.data) return <ErrorState error={res.error} onRetry={res.refetch} />;
  const items = getCached<Page<Order>>(key)?.items ?? res.data?.items;
  return (
    <>
      <div className={s.boardTools}>
        <label className={s.switch}>
          <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} />
          <span aria-hidden="true" />
          <Icon name="bell" size={16} /> {t('p.sound')}
        </label>
      </div>
      {!items ? (
        <div className={s.board}>
          {COLS.map((c) => (
            <Skeleton key={c.id} h={260} r={20} />
          ))}
        </div>
      ) : (
        <>
          {items.filter((o) => o.status !== 'rejected').length === 0 && (
            <p className={s.hint}>
              <Icon name="chef" size={18} /> {t('p.emptyAll')}{' '}
              <a href="#/r/bayt-alkabsa" target="_blank" rel="noopener">
                {t('p.toApp')} ↗
              </a>
            </p>
          )}
          <div className={s.board}>
            {COLS.map((c) => {
              const list = items.filter((o) => c.statuses.includes(o.status));
              return (
                <section key={c.id} className={s.col} data-col={c.id} aria-labelledby={`col-${c.id}`}>
                  <h2 id={`col-${c.id}`}>
                    {t(`p.col.${c.id}`)} <span className="num">{list.length}</span>
                  </h2>
                  {list.length === 0 ? (
                    <p className={s.colEmpty}>{t('p.empty')}</p>
                  ) : (
                    list.map((o) => <OrderCard key={o.id} o={o} now={now} onChange={(next, opt) => onChange(o, next, opt)} />)
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

function Menu() {
  const { t, l } = useI18n();
  const res = useQuery('partner:menu', api.partner.menu);
  const update = async (m: MenuItem, body: { available?: boolean; price?: number }) => {
    const prev = getCached<MenuItem[]>('partner:menu');
    setCached<MenuItem[]>('partner:menu', (old) => (old ?? []).map((x) => (x.id === m.id ? { ...x, ...body } : x)));
    try {
      await api.partner.updateItem(m.id, body);
      toast(t('p.menu.updated'), { tone: 'info' });
      invalidate('restaurant:');
    } catch {
      if (prev) setCached('partner:menu', () => prev);
      toast(t('error.generic'), { tone: 'err' });
    }
  };
  if (res.status === 'error' && !res.data) return <ErrorState error={res.error} onRetry={res.refetch} />;
  if (!res.data) return <Skeleton h={400} r={20} />;
  return (
    <ul className={s.menu}>
      {res.data.map((m) => (
        <li key={m.id} data-off={!m.available || undefined}>
          <span className={s.menuArt}>
            <FoodArt kind={m.art} />
          </span>
          <span className={s.menuName}>
            <b>{l(m.name)}</b>
            <small>{l(m.desc)}</small>
          </span>
          <label className={s.price}>
            <span className="sr-only">{t('p.menu.price')}</span>
            <input
              type="number"
              min={1}
              defaultValue={m.price}
              onBlur={(e) => {
                const v = Number(e.target.value);
                if (v > 0 && v !== m.price) update(m, { price: v });
              }}
            />
            <small>{t('common.sar')}</small>
          </label>
          <label className={s.switch}>
            <input type="checkbox" checked={m.available} onChange={(e) => update(m, { available: e.target.checked })} />
            <span aria-hidden="true" />
            {m.available ? t('p.menu.available') : t('p.menu.soldOut')}
          </label>
        </li>
      ))}
    </ul>
  );
}

function Stats() {
  const { t, l, lang } = useI18n();
  const res = useQuery('partner:stats', api.partner.stats, { refetchMs: 10_000 });
  if (res.status === 'error' && !res.data) return <ErrorState error={res.error} onRetry={res.refetch} />;
  if (!res.data) return <Skeleton h={400} r={20} />;
  const d = res.data;
  const max = Math.max(1, ...d.hourly.map((h) => h.orders));
  const kpis: [string, string][] = [
    [t('p.stats.revenue'), `${amount(d.today.revenue, lang)} ${t('common.sar')}`],
    [t('p.stats.orders'), number(d.today.orders, lang)],
    [t('p.stats.prep'), t('common.min', { n: d.today.avgPrep })],
    [t('p.stats.rating'), `★ ${d.today.rating.toFixed(1)}`],
  ];
  return (
    <div className={s.stats}>
      <div className={s.kpis}>
        {kpis.map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <b className="num">{v}</b>
          </div>
        ))}
      </div>
      <section className={s.panel}>
        <h2>{t('p.stats.hourly')}</h2>
        <div className={s.bars} role="img" aria-label={t('p.stats.hourly')}>
          {d.hourly.slice(8).map((h) => (
            <span key={h.hour} style={{ '--h': h.orders / max } as CSSProperties} title={`${h.hour}:00 — ${h.orders}`}>
              <i />
              <small className="num">{h.hour % 3 === 0 ? h.hour : ''}</small>
            </span>
          ))}
        </div>
      </section>
      <section className={s.panel}>
        <h2>{t('p.stats.top')}</h2>
        <ol className={s.top}>
          {d.top.map((x) => (
            <li key={x.itemId}>
              <span className={s.menuArt}>
                <FoodArt kind={x.art} />
              </span>
              <b>{l(x.name)}</b>
              <span className="num">×{x.qty}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function History() {
  const { t, l, lang } = useI18n();
  const [page, setPage] = useState(1);
  const res = useQuery(`partner:history:${page}`, () => api.partner.orders('history', page));
  if (res.status === 'error' && !res.data) return <ErrorState error={res.error} onRetry={res.refetch} />;
  if (!res.data) return <Skeleton h={400} r={20} />;
  if (!res.data.items.length) return <EmptyState title={t('p.empty')} />;
  return (
    <>
      <ul className={s.history}>
        {res.data.items.map((o) => (
          <li key={o.id}>
            <b className="num ltr">{o.number}</b>
            <span>{o.lines.map((x) => `${x.qty}× ${l(x.name)}`).join('، ')}</span>
            <small className="num">
              {date(o.createdAt, lang, { day: 'numeric', month: 'short' })} {time(o.createdAt, lang)}
            </small>
            <Badge tone={o.status === 'delivered' ? 'green' : 'danger'}>{t(`track.s.${o.status}`)}</Badge>
            <Money value={o.totals.subtotal - o.totals.discount} size="sm" />
          </li>
        ))}
      </ul>
      <Pagination page={res.data.page} pages={res.data.pages} onPage={setPage} />
    </>
  );
}

export default function Partner({ params }: { params: { section?: string } }) {
  const { t, l, lang, setLang } = useI18n();
  const user = useUser();
  const { theme, toggle } = useTheme('sufra-theme', { light: '#fff8ee', dark: '#17110d' });
  const section = SECTIONS.some(([x]) => x === params.section) ? params.section! : 'board';
  const rest = useQuery(user?.role === 'partner' ? 'partner:restaurant' : null, api.partner.restaurant);
  usePageMeta(`${t(`p.${section}`)} · ${t('p.title')}`, t('app.name'));

  if (!user || user.role !== 'partner')
    return (
      <div className="container" style={{ paddingBlock: 56 }}>
        <EmptyState title={t('p.forbidden.title')} body={t('p.forbidden.body')} action={<Button onClick={() => navigate('/login?next=%2Fpartner')}>{t('nav.login')}</Button>} />
      </div>
    );

  const r = rest.data;
  return (
    <div className={s.shell}>
      <aside className={s.side}>
        <div className={s.brand}>
          {r ? <Logo name={l(r.name)} colors={r.colors} size={42} /> : <Skeleton w={42} h={42} r={13} />}
          <span>
            <b>{r ? l(r.name) : '…'}</b>
            <small>{t('p.title')}</small>
          </span>
        </div>
        {r && (
          <button
            className={s.status}
            data-paused={!r.open || undefined}
            onClick={async () => {
              const next = r.open;
              setCached('partner:restaurant', () => ({ ...r, open: !next }));
              await api.partner.setPaused(next).catch(() => null);
              invalidate('partner:restaurant');
              invalidate('restaurant');
            }}
          >
            <i /> {r.open ? t('p.open') : t('p.paused')} <span>{r.open ? t('p.pause') : t('p.resume')}</span>
          </button>
        )}
        <nav className={s.nav}>
          {SECTIONS.map(([id, icon]) => (
            <Link key={id} to={id === 'board' ? '/partner' : `/partner/${id}`} aria-current={section === id ? 'page' : undefined}>
              <Icon name={icon} size={19} /> <span>{t(`p.${id}`)}</span>
            </Link>
          ))}
        </nav>
        <div className={s.sideFoot}>
          <Link to="/" className={s.sideLink} target="_blank" rel="noopener">
            <Icon name="home" size={18} /> <span>{t('p.toApp')}</span>
          </Link>
          <div className={s.toggles}>
            <button onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} aria-label={t('nav.langLabel')}>
              {lang === 'ar' ? 'EN' : 'ع'}
            </button>
            <button onClick={toggle} aria-label={theme === 'dark' ? t('nav.theme.light') : t('nav.theme.dark')}>
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
            </button>
            <button
              onClick={async () => {
                await session.logout();
                navigate('/');
              }}
              aria-label={t('auth.logout')}
            >
              <Icon name="logout" size={18} />
            </button>
          </div>
        </div>
      </aside>
      <div className={s.main} key={section}>
        <h1>{t(`p.${section}`)}</h1>
        {section === 'board' && <Board />}
        {section === 'menu' && <Menu />}
        {section === 'stats' && <Stats />}
        {section === 'history' && <History />}
      </div>
    </div>
  );
}
