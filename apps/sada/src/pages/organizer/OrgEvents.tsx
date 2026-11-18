import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { Link } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useState } from 'react';
import { api } from '../../api/services';
import type { OrgEventRow } from '../../api/types';
import { Icon } from '../../components/Icon';
import { Poster } from '../../components/Poster';
import { Badge, Button, Dialog, EmptyState, ErrorState, Money, Skeleton } from '../../components/ui';
import { dateTime, errText } from '../../lib/fmt';
import p from '../pages.module.css';
import o from './org.module.css';

const tone = (s: string) => (s === 'on_sale' ? 'green' : s === 'paused' || s === 'coming_soon' ? 'warn' : s === 'sold_out' ? 'accent' : 'danger');

export default function OrgEvents() {
  const { t, l, lang } = useI18n();
  const q = useQuery('org:events', () => api.org.events(), { staleMs: 10_000, refetchMs: 15_000 });
  const [target, setTarget] = useState<OrgEventRow | null>(null);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    if (!target) return;
    setBusy(true);
    try {
      await api.org.setStatus(target.id, target.status === 'paused' ? 'on_sale' : 'paused');
      toast(t(target.status === 'paused' ? 'org.resumed' : 'org.paused'));
      invalidate('org:');
      invalidate('events');
      invalidate('event:');
      invalidate('avail:');
      setTarget(null);
    } catch (e) {
      toast(errText(e, t), { tone: 'err' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={p.stack}>
      <div className={p.head}>
        <h1>{t('org.events.title')}</h1>
        <p>{t('org.events.sub')}</p>
      </div>
      {q.status === 'error' ? (
        <ErrorState error={q.error} onRetry={q.refetch} />
      ) : q.status === 'loading' ? (
        <div className={o.cards}>
          <Skeleton h={190} r={20} />
          <Skeleton h={190} r={20} />
        </div>
      ) : q.data!.length === 0 ? (
        <EmptyState art={<Icon name="calendar" size={64} />} title={t('org.events.none')} />
      ) : (
        <ul className={o.cards}>
          {q.data!.map((e) => {
            const pct = e.capacity ? e.sold / e.capacity : 0;
            const canToggle = !e.ended && (e.status === 'on_sale' || e.status === 'paused' || e.status === 'sold_out');
            return (
              <li key={e.id} className={o.eventCard}>
                <div className={o.eventTop}>
                  <Poster event={e} variant="thumb" />
                  <div>
                    <b>{l(e.title)}</b>
                    <span className="num">{dateTime(e.startsAt, lang)}</span>
                    <span>{l(e.venue.name)}</span>
                    <Badge tone={e.ended ? 'neutral' : tone(e.status)}>{e.ended ? t('ribbon.ended') : t(`status.${e.status}`)}</Badge>
                  </div>
                </div>
                <div className={o.progress} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)} aria-label={t('org.sellThrough')}>
                  <i style={{ transform: `scaleX(${Math.max(0.02, pct)})` }} />
                </div>
                <div className={o.numbers}>
                  <span>
                    <b className="num">
                      {e.sold}/{e.capacity}
                    </b>{' '}
                    {t('org.sold')} · <b className="num">{Math.round(pct * 100)}%</b>
                  </span>
                  <Money value={e.revenue} size="sm" />
                </div>
                <div className={p.row}>
                  <Link to={`/organizer/event/${e.id}`} className={p.chip}>
                    <Icon name="chart" size={16} /> {t('org.stats')}
                  </Link>
                  <Link to={`/organizer/scanner?event=${e.id}`} className={p.chip}>
                    <Icon name="qr" size={16} /> {t('nav.scanner')}
                  </Link>
                  {canToggle && (
                    <Button variant="quiet" size="sm" onClick={() => setTarget(e)}>
                      <Icon name={e.status === 'paused' ? 'play' : 'pause'} size={16} /> {e.status === 'paused' ? t('org.resume') : t('org.pause')}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Dialog open={!!target} onClose={() => setTarget(null)} title={target?.status === 'paused' ? t('org.resume.title') : t('org.pause.title')}>
        <div className={o.dlg}>
          <p>{target?.status === 'paused' ? t('org.resume.body') : t('org.pause.body')}</p>
          <div className={p.row}>
            <Button onClick={toggle} loading={busy}>
              {t('common.done')}
            </Button>
            <Button variant="quiet" onClick={() => setTarget(null)}>
              {t('common.cancel')}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
