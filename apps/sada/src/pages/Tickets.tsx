import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { Link, setQuery, useLocation, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useState } from 'react';
import { api } from '../api/services';
import type { IncomingTransfer, Ticket, TransferView } from '../api/types';
import { Icon } from '../components/Icon';
import { Poster } from '../components/Poster';
import { Badge, Button, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { dateTime, errText } from '../lib/fmt';
import { tabKeyHandler, useNow } from '../lib/hooks';
import { useRequireUser } from '../state/guard';
import p from './pages.module.css';
import k from './tickets.module.css';

const TABS = ['upcoming', 'past', 'transfers'] as const;
type Tab = (typeof TABS)[number];

export function ticketTone(tk: Ticket) {
  return tk.status === 'valid' ? 'green' : tk.status === 'used' ? 'neutral' : 'warn';
}

export function TicketCard({ tk, now }: { tk: Ticket; now: number }) {
  const { t, l, lang } = useI18n();
  const doors = Date.parse(tk.event.doorsAt);
  const end = Date.parse(tk.event.startsAt) + tk.event.durationMin * 60e3;
  const ready = tk.status === 'valid' && doors - now <= 3 * 3600e3 && now < end;
  return (
    <Link to={`/tickets/${tk.id}`} className={k.card}>
      <Poster event={tk.event} variant="thumb" />
      <div className={k.info}>
        <b>{l(tk.event.title)}</b>
        <span className="num">{dateTime(tk.event.startsAt, lang)}</span>
        <span>
          <Icon name="pin" size={14} /> {l(tk.event.venue.name)}
        </span>
        <span>
          <Icon name="qr" size={14} />{' '}
          {tk.seat ? t('ticket.seatLine', { section: l(tk.sectionName), row: tk.seat.row, n: tk.seat.n }) : `${l(tk.sectionName)} · ${t('ticket.standing')}`} · {t('ticket.gate')} <b className="ltr">{tk.gate}</b>
        </span>
        <div className={k.chips}>
          <Badge tone={ticketTone(tk)}>{t(`ticket.status.${tk.status}`)}</Badge>
          {tk.transfer && <Badge tone="warn">{t('ticket.transferPending')}</Badge>}
          {tk.transferredFrom && <Badge tone="neutral">{t('ticket.from', { name: tk.transferredFrom })}</Badge>}
          {ready && (
            <span className={k.ready}>
              <Icon name="door" size={14} /> {t('ticket.ready')}
            </span>
          )}
        </div>
      </div>
      {tk.status === 'valid' ? (
        <span className={k.foil}>
          <small>{t('ticket.gate')}</small>
          <b className="ltr num">{tk.gate}</b>
        </span>
      ) : (
        <Icon name="chevron-end" size={20} className={k.go} />
      )}
    </Link>
  );
}

function List({ status, now }: { status: 'upcoming' | 'past'; now: number }) {
  const { t } = useI18n();
  const q = useQuery(`tickets:${status}`, () => api.tickets.list(status), { staleMs: 10_000 });
  if (q.status === 'error') return <ErrorState error={q.error} onRetry={q.refetch} />;
  if (q.status === 'loading')
    return (
      <div className={p.list}>
        <Skeleton h={110} r={18} />
        <Skeleton h={110} r={18} />
      </div>
    );
  if (!q.data!.length)
    return (
      <EmptyState
        art={<Icon name="receipt" size={64} />}
        title={t(`tickets.empty.${status}.title`)}
        body={t(`tickets.empty.${status}.body`)}
        action={
          status === 'upcoming' ? (
            <Link to="/events" className={p.chip}>
              {t('tickets.browse')}
            </Link>
          ) : undefined
        }
      />
    );
  return (
    <ul className={p.list}>
      {q.data!.map((tk) => (
        <li key={tk.id}>
          <TicketCard tk={tk} now={now} />
        </li>
      ))}
    </ul>
  );
}

function Transfers({ now }: { now: number }) {
  const { t, l, lang } = useI18n();
  const inc = useQuery('transfers:in', () => api.transfers.incoming(), { staleMs: 5000, refetchMs: 15_000 });
  const out = useQuery('transfers:out', () => api.transfers.outgoing(), { staleMs: 5000 });
  const [busy, setBusy] = useState<string | null>(null);

  const act = async (id: string, kind: 'accept' | 'decline' | 'cancel') => {
    setBusy(id + kind);
    try {
      await api.transfers[kind](id);
      toast(t(`transfer.done.${kind}`));
      invalidate('');
    } catch (e) {
      toast(errText(e, t), { tone: 'err' });
      invalidate('');
    } finally {
      setBusy(null);
    }
  };

  if (inc.status === 'error') return <ErrorState error={inc.error} onRetry={inc.refetch} />;
  if (inc.status === 'loading') return <Skeleton h={120} r={18} />;
  const incoming: IncomingTransfer[] = inc.data ?? [];
  const outgoing: TransferView[] = out.data ?? [];
  return (
    <div className={p.stack}>
      <section aria-labelledby="tr-in" className={p.stack}>
        <h2 id="tr-in" className={k.h2}>
          {t('transfer.incoming')}
        </h2>
        {incoming.length === 0 ? (
          <p className={p.muted}>{t('transfer.incoming.none')}</p>
        ) : (
          <ul className={p.list}>
            {incoming.map((tr) => (
              <li key={tr.id} className={k.transfer}>
                <div className={k.transferTop}>
                  <Icon name="repeat" size={20} />
                  <b>{t('transfer.from', { name: tr.fromName })}</b>
                </div>
                <div className={k.cardStatic}>
                  <Poster event={tr.ticket.event} variant="thumb" />
                  <div className={k.info}>
                    <b>{l(tr.ticket.event.title)}</b>
                    <span className="num">{dateTime(tr.ticket.event.startsAt, lang)}</span>
                    <span>
                      <Icon name="qr" size={14} />{' '}
                      {tr.ticket.seat ? t('ticket.seatLine', { section: l(tr.ticket.sectionName), row: tr.ticket.seat.row, n: tr.ticket.seat.n }) : l(tr.ticket.sectionName)}
                    </span>
                  </div>
                </div>
                <div className={p.row}>
                  <Button size="sm" loading={busy === tr.id + 'accept'} onClick={() => act(tr.id, 'accept')}>
                    <Icon name="check" size={16} /> {t('transfer.accept')}
                  </Button>
                  <Button size="sm" variant="outline" loading={busy === tr.id + 'decline'} onClick={() => act(tr.id, 'decline')}>
                    {t('transfer.decline')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {outgoing.length > 0 && (
        <section aria-labelledby="tr-out" className={p.stack}>
          <h2 id="tr-out" className={k.h2}>
            {t('transfer.outgoing')}
          </h2>
          <ul className={p.list}>
            {outgoing.map((tr) => (
              <li key={tr.id} className={p.orderRow}>
                <div>
                  <b>{t('transfer.to', { name: tr.toName })}</b>
                  <small className="ltr num">{tr.toPhone}</small>
                </div>
                <Badge tone="warn">{t('ticket.transferPending')}</Badge>
                <Button size="sm" variant="outline" loading={busy === tr.id + 'cancel'} onClick={() => act(tr.id, 'cancel')}>
                  {t('common.cancel')}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <span className="sr-only">{now ? '' : ''}</span>
    </div>
  );
}

export default function Tickets() {
  const { t } = useI18n();
  const user = useRequireUser('/tickets');
  const { query } = useLocation();
  const tab: Tab = (TABS as readonly string[]).includes(query.get('tab') ?? '') ? (query.get('tab') as Tab) : 'upcoming';
  const rtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
  const now = useNow(30_000);
  const inc = useQuery(user ? 'transfers:in' : null, () => api.transfers.incoming(), { staleMs: 5000, refetchMs: 15_000 });
  usePageMeta(t('tickets.title'), t('app.name'));
  if (!user) return null;
  const go = (x: Tab) => setQuery({ tab: x === 'upcoming' ? null : x });

  return (
    <div className={p.mid}>
      <div className={p.head}>
        <h1>{t('tickets.title')}</h1>
      </div>
      <div className={p.tabs} role="tablist" aria-label={t('tickets.title')} onKeyDown={tabKeyHandler([...TABS], tab, go, rtl)}>
        {TABS.map((x) => (
          <button key={x} id={`tab-${x}`} role="tab" aria-selected={tab === x} aria-controls={`panel-${x}`} tabIndex={tab === x ? 0 : -1} onClick={() => go(x)}>
            {t(`tickets.tab.${x}`)}
            {x === 'transfers' && (inc.data?.length ?? 0) > 0 && <span className={p.count}>{inc.data!.length}</span>}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'transfers' ? <Transfers now={now} /> : <List status={tab} now={now} />}
      </div>
    </div>
  );
}
