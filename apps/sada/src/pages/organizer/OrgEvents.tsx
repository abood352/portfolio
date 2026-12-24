import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { Link } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useState } from 'react';
import { api } from '../../api/services';
import type { OrgEventRow } from '../../api/types';
import { Icon } from '../../components/Icon';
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
      </div>
      {q.status === 'error' ? (
        <ErrorState error={q.error} onRetry={q.refetch} />
      ) : q.status === 'loading' ? (
        <Skeleton h={240} r={0} />
      ) : q.data!.length === 0 ? (
        <EmptyState art={<Icon name="calendar" size={64} />} title={t('org.events.none')} />
      ) : (
        <div className={o.tableWrap}>
          <table className={o.table}>
            <thead>
              <tr>
                <th scope="col">{t('org.nav.events')}</th>
                <th scope="col">{t('events.status')}</th>
                <th scope="col">{t('org.sold')}</th>
                <th scope="col">{t('org.kpi.revenue')}</th>
                <th scope="col">
                  <span className="sr-only">{t('org.stats')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {q.data!.map((e) => {
                const canToggle = !e.ended && (e.status === 'on_sale' || e.status === 'paused' || e.status === 'sold_out');
                return (
                  <tr key={e.id}>
                    <th scope="row">
                      {l(e.title)}
                      <small className="num">{dateTime(e.startsAt, lang)}</small>
                      <small>{l(e.venue.name)}</small>
                    </th>
                    <td>
                      <Badge tone={e.ended ? 'neutral' : tone(e.status)}>{e.ended ? t('ribbon.ended') : t(`status.${e.status}`)}</Badge>
                    </td>
                    <td className="num">
                      {e.sold}/{e.capacity} ({e.capacity ? Math.round((e.sold / e.capacity) * 100) : 0}%)
                    </td>
                    <td>
                      <Money value={e.revenue} size="sm" />
                    </td>
                    <td>
                      <div className={p.row}>
                        <Link to={`/organizer/event/${e.id}`} className={p.chip}>
                          {t('org.stats')}
                        </Link>
                        <Link to={`/organizer/scanner?event=${e.id}`} className={p.chip}>
                          {t('nav.scanner')}
                        </Link>
                        {canToggle && (
                          <Button variant="quiet" size="sm" onClick={() => setTarget(e)}>
                            {e.status === 'paused' ? t('org.resume') : t('org.pause')}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">{t('org.csv.total')}</th>
                <td />
                <td className="num">
                  {q.data!.reduce((n, e) => n + e.sold, 0)}/{q.data!.reduce((n, e) => n + e.capacity, 0)}
                </td>
                <td>
                  <Money value={Math.round(q.data!.reduce((n, e) => n + e.revenue, 0) * 100) / 100} size="sm" />
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <Dialog open={!!target} onClose={() => setTarget(null)} title={target?.status === 'paused' ? t('org.resume.title') : t('org.pause.title')}>
        <div className={o.dlg}>
          <p>{target?.status === 'paused' ? t('org.resume.body') : t('org.pause.body')}</p>
          <div className={p.row}>
            <Button onClick={toggle} loading={busy}>
              {t(target?.status === 'paused' ? 'org.resume.confirm' : 'org.pause.confirm')}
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
