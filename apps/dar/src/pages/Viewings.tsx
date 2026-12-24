import { date as fmtDate, hijri } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useState } from 'react';
import { api } from '../api/services';
import type { Viewing, ViewingStatus } from '../api/types';
import { slotLabel } from '../components/BookViewing';
import { groupByDate } from '../components/format';
import { Icon } from '../components/Icon';
import { PropertyArt } from '../components/PropertyArt';
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '../components/ui';
import p from './pages.module.css';
import { useRequireUser } from './Saved';

const OPEN: ViewingStatus[] = ['requested', 'proposed', 'confirmed'];
const TONE: Record<ViewingStatus, 'neutral' | 'accent' | 'green' | 'warn' | 'danger'> = {
  requested: 'warn',
  proposed: 'accent',
  confirmed: 'green',
  declined: 'danger',
  cancelled: 'neutral',
  done: 'neutral',
};

export default function Viewings() {
  const { t } = useI18n();
  usePageMeta(t('v.title'), t('app.name'));
  const user = useRequireUser('/viewings');
  const q = useQuery(user ? 'viewings' : null, api.viewings.mine, { refetchMs: 8000 });
  if (!user) return null;

  const today = new Date().toISOString().slice(0, 10);
  const isUpcoming = (v: Viewing) => OPEN.includes(v.status) && v.date >= today;
  const upcoming = q.data?.filter(isUpcoming) ?? [];
  const past = (q.data?.filter((v) => !isUpcoming(v)) ?? []).reverse();

  return (
    <div className={`container ${p.page}`}>
      <div className={p.pageHead}>
        <h1>{t('v.title')}</h1>
      </div>
      {q.status === 'error' ? (
        <ErrorState error={q.error} onRetry={q.refetch} />
      ) : !q.data ? (
        <div className={p.vList}>
          {Array.from({ length: 2 }, (_, i) => (
            <Skeleton key={i} h={120} r={4} />
          ))}
        </div>
      ) : !q.data.length ? (
        <EmptyState art={<Icon name="calendar" size={44} />} title={t('v.empty.title')} body={t('v.empty.body')} action={<Button onClick={() => navigate('/search?purpose=sale')}>{t('error.404.cta')}</Button>} />
      ) : (
        <>
          {upcoming.length > 0 && (
            <section aria-labelledby="h-up">
              <h2 id="h-up" className={p.h3}>
                {t('v.upcoming')}
              </h2>
              <Days rows={upcoming} />
            </section>
          )}
          {past.length > 0 && (
            <section aria-labelledby="h-past" style={{ marginTop: 28 }}>
              <h2 id="h-past" className={p.h3}>
                {t('v.past')}
              </h2>
              <Days rows={past} />
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Days({ rows }: { rows: Viewing[] }) {
  const { lang } = useI18n();
  return groupByDate(rows).map(([date, items]) => (
    <div key={date}>
      <h3 className={p.day}>{fmtDate(date + 'T12:00:00', lang, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
      <ul className={p.vList}>
        {items.map((v) => (
          <ViewingCard key={v.id} v={v} />
        ))}
      </ul>
    </div>
  ));
}

function ViewingCard({ v }: { v: Viewing }) {
  const { t, l, lang } = useI18n();
  const [busy, setBusy] = useState<'cancel' | 'accept' | null>(null);
  const act = async (kind: 'cancel' | 'accept') => {
    setBusy(kind);
    try {
      await (kind === 'cancel' ? api.viewings.cancel(v.id) : api.viewings.acceptProposal(v.id));
      toast(kind === 'cancel' ? t('v.cancelled') : t('v.accepted'), { tone: kind === 'cancel' ? 'info' : undefined });
      invalidate('viewings');
    } catch {
      toast(t('error.generic'), { tone: 'err' });
    } finally {
      setBusy(null);
    }
  };
  const when = v.date + 'T12:00:00';
  const closed = !OPEN.includes(v.status) || v.date < new Date().toISOString().slice(0, 10);
  return (
    <li className={p.vCard} data-closed={closed || undefined}>
      <PropertyArt type={v.listing.type} palette={v.listing.palette} seed={v.listing.id} className={p.vArt} />
      <div className={p.vBody}>
        <div className={p.vTop}>
          <Badge tone={TONE[v.status]}>{t(`v.status.${v.status}`)}</Badge>
          <span className="num ltr">{v.listing.ref}</span>
        </div>
        <Link to={`/l/${v.listing.id}`} className={p.vTitle}>
          {l(v.listing.title)}
        </Link>
        <p className={p.vWhen}>
          <Icon name="calendar" size={16} />
          <b>{fmtDate(when, lang, { weekday: 'long', day: 'numeric', month: 'long' })}</b>
          <span className="num">{slotLabel(v.slot, lang)}</span>
        </p>
        <p className={p.vMeta}>
          {t('v.hijri', { date: hijri(when, lang) })} · {l(v.agency.name)} ({l(v.agency.agent)})
        </p>
        {v.status === 'proposed' && v.proposed && (
          <div className={p.proposal} role="status">
            <Icon name="clock" size={18} />
            <span>{t('v.proposal', { date: fmtDate(v.proposed.date + 'T12:00:00', lang, { weekday: 'long', day: 'numeric', month: 'long' }), slot: slotLabel(v.proposed.slot, lang) })}</span>
            <Button size="sm" loading={busy === 'accept'} onClick={() => act('accept')}>
              {t('v.accept')}
            </Button>
          </div>
        )}
      </div>
      {!closed && (
        <Button variant="quiet" size="sm" className={p.vCancel} loading={busy === 'cancel'} onClick={() => act('cancel')}>
          {t('v.cancel')}
        </Button>
      )}
    </li>
  );
}
