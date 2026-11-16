import { date } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { useEffect, useState } from 'react';
import { api } from '../api/services';
import type { Order } from '../api/types';
import { FoodArt, Logo } from '../components/FoodArt';
import { Icon } from '../components/Icon';
import { Button, EmptyState, ErrorState, Money, Pagination, Skeleton } from '../components/ui';
import { useUser } from '../state/session';
import p from './pages.module.css';

const LIVE = ['placed', 'accepted', 'preparing', 'ready', 'picked_up'];

function Row({ o }: { o: Order }) {
  const { t, l, lang } = useI18n();
  const live = LIVE.includes(o.status);
  const status = o.status === 'accepted' ? 'preparing' : o.status;
  return (
    <li>
      <Link to={`/track/${o.id}`} className={p.orderRow} data-live={live || undefined}>
        <Logo name={l(o.restaurant.name)} colors={o.restaurant.colors} size={48} />
        <span className={p.orderInfo}>
          <b>{l(o.restaurant.name)}</b>
          <small>{o.lines.map((x) => `${x.qty}× ${l(x.name)}`).join('، ')}</small>
          <small className="num">
            {date(o.createdAt, lang, { day: 'numeric', month: 'short' })} · {o.number}
          </small>
        </span>
        <span className={p.orderEnd}>
          <span className={p.statusTag} data-status={o.status}>
            {live && <i />}
            {t(`track.s.${status}`)}
          </span>
          <Money value={o.totals.total} size="sm" />
        </span>
        <Icon name="chevron-end" size={18} />
      </Link>
    </li>
  );
}

export default function Orders() {
  const { t } = useI18n();
  const user = useUser();
  const [page, setPage] = useState(1);
  const res = useQuery(user ? `orders:${page}` : null, () => api.orders.mine(page), { refetchMs: 5000 });
  usePageMeta(t('orders.title'), t('app.name'));
  useEffect(() => {
    if (!user) navigate('/login?next=%2Forders', { replace: true });
  }, [user]);
  if (!user) return null;

  const live = res.data?.items.filter((o) => LIVE.includes(o.status)) ?? [];
  const past = res.data?.items.filter((o) => !LIVE.includes(o.status)) ?? [];

  return (
    <div className={`container ${p.orders}`}>
      <h1>{t('orders.title')}</h1>
      {res.status === 'error' && !res.data ? (
        <ErrorState error={res.error} onRetry={res.refetch} />
      ) : !res.data ? (
        <div className={p.stack}>
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} h={88} r={20} />
          ))}
        </div>
      ) : res.data.items.length === 0 ? (
        <EmptyState art={<FoodArt kind="rice" />} title={t('orders.empty.title')} body={t('orders.empty.body')} action={<Button onClick={() => navigate('/')}>{t('cart.empty.cta')}</Button>} />
      ) : (
        <>
          {live.length > 0 && (
            <section className={p.section}>
              <h2>{t('orders.active')}</h2>
              <ul className={p.orderList}>
                {live.map((o) => (
                  <Row key={o.id} o={o} />
                ))}
              </ul>
            </section>
          )}
          {past.length > 0 && (
            <section className={p.section}>
              <h2>{t('orders.past')}</h2>
              <ul className={p.orderList}>
                {past.map((o) => (
                  <Row key={o.id} o={o} />
                ))}
              </ul>
            </section>
          )}
          <Pagination page={res.data.page} pages={res.data.pages} onPage={setPage} />
        </>
      )}
    </div>
  );
}
