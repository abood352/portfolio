import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { useLocation } from '@pf/core/react/router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../api/services';
import { qrFor } from '../../api/qr';
import type { DemoTicket, ScanOutcome, ScanResult } from '../../api/types';
import { getVenue } from '../../api/venues';
import { Icon, type IconName } from '../../components/Icon';
import { Button, ErrorState, Skeleton } from '../../components/ui';
import { errText, eventTime } from '../../lib/fmt';
import { riyadhDate, today } from '../../api/util';
import { serverNow } from '../../lib/serverClock';
import p from '../pages.module.css';
import o from './org.module.css';

const RESULTS: Record<ScanResult, { icon: IconName; tone: 'ok' | 'warn' | 'bad' }> = {
  valid: { icon: 'check', tone: 'ok' },
  already_used: { icon: 'repeat', tone: 'warn' },
  wrong_gate: { icon: 'door', tone: 'warn' },
  wrong_event: { icon: 'x', tone: 'bad' },
  refunded: { icon: 'return', tone: 'bad' },
  expired_qr: { icon: 'clock', tone: 'warn' },
  invalid: { icon: 'alert', tone: 'bad' },
};

interface Shown {
  result: ScanResult;
  ticket?: ScanOutcome['ticket'];
  n: number;
}

/**
 * The gate scanner simulator. A real scanner reads a QR; here you type or paste a ticket code / QR payload, or press a
 * "simulate" button that scans one of the event's real tickets. The result fills the screen with an icon, a word and a
 * colour (never colour alone) and is announced to screen readers; the field keeps focus for a fast keyboard flow.
 */
export default function Scanner() {
  const { t, l, lang } = useI18n();
  const { query } = useLocation();
  const events = useQuery('org:events', () => api.org.events(), { staleMs: 10_000 });
  const list = useMemo(() => (events.data ?? []).filter((e) => !e.ended && e.status !== 'cancelled'), [events.data]);
  const [eventId, setEventId] = useState(query.get('event') ?? '');
  const [gate, setGate] = useState('');
  const [value, setValue] = useState('');
  const [shown, setShown] = useState<Shown | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const seq = useRef(0);

  useEffect(() => {
    if (!list.length || (eventId && list.some((e) => e.id === eventId))) return; // an unknown or ended ?event= falls back too
    const tonight = list.find((e) => riyadhDate(Date.parse(e.startsAt)) === today());
    setEventId((tonight ?? list[0]).id);
  }, [list, eventId]);
  const ev = list.find((e) => e.id === eventId);
  const venue = ev ? getVenue(ev.venue.id) : undefined;
  useEffect(() => {
    if (venue && !venue.gates.includes(gate)) setGate(venue.gates[0]);
  }, [venue, gate]);

  const checkins = useQuery(ev ? `checkins:${ev.id}` : null, () => api.org.checkins(ev!.id), { staleMs: 0, refetchMs: 4000 });
  const demo = useQuery(ev ? `org:demo:${ev.id}` : null, () => api.org.demoTickets(ev!.id), { staleMs: 0 });

  const scan = async (body: { payload?: string; code?: string }) => {
    if (!ev || !gate || busy) return;
    const mine = ++seq.current;
    setBusy(true);
    setErr('');
    setShown(null);
    try {
      const r = await api.org.scan({ eventId: ev.id, gate, ...body });
      invalidate(`checkins:${ev.id}`);
      invalidate(`org:demo:${ev.id}`);
      if (mine === seq.current) setShown({ result: r.result, ticket: r.ticket, n: mine });
    } catch (e) {
      if (mine === seq.current) setErr(errText(e as ApiError, t));
    } finally {
      if (mine === seq.current) {
        setBusy(false);
        setValue('');
        input.current?.focus();
      }
    }
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = value.trim();
    if (!v) return;
    scan(v.toUpperCase().startsWith('SD1.') ? { payload: v } : { code: v });
  };

  // simulate buttons use real tickets of this event
  const tk = demo.data?.tickets ?? [];
  const pickValid = (sameGate: boolean) => tk.find((x) => x.status === 'valid' && (x.gate === gate) === sameGate);
  const sims: { key: string; icon: IconName; ticket?: DemoTicket | null; run: (x?: DemoTicket) => void }[] = [
    { key: 'valid', icon: 'check', ticket: pickValid(true), run: (x) => scan({ payload: qrFor(x!, serverNow()) }) },
    { key: 'wrong_gate', icon: 'door', ticket: pickValid(false), run: (x) => scan({ payload: qrFor(x!, serverNow()) }) },
    { key: 'already_used', icon: 'repeat', ticket: tk.find((x) => x.status === 'used'), run: (x) => scan({ code: x!.code }) },
    { key: 'refunded', icon: 'return', ticket: tk.find((x) => x.status === 'refunded'), run: (x) => scan({ code: x!.code }) },
    { key: 'wrong_event', icon: 'x', ticket: demo.data?.other, run: (x) => scan({ code: x!.code }) },
    { key: 'expired_qr', icon: 'clock', ticket: pickValid(true) ?? pickValid(false), run: (x) => scan({ payload: qrFor(x!, serverNow() - 100_000) }) },
    { key: 'invalid', icon: 'alert', ticket: {} as DemoTicket, run: () => scan({ payload: 'SD1.nope.0.000000' }) },
  ];

  const res = shown && RESULTS[shown.result];
  return (
    <div className={p.stack}>
      <div className={p.head}>
        <h1>{t('nav.scanner')}</h1>
        <p>{t('scan.sub')}</p>
      </div>

      {events.status === 'error' ? (
        <ErrorState error={events.error} onRetry={events.refetch} />
      ) : events.status === 'loading' ? (
        <Skeleton h={160} r={20} />
      ) : (
        <>
          <div className={o.scanCfg}>
            <label>
              <span>{t('scan.event')}</span>
              <select value={eventId} onChange={(e) => setEventId(e.target.value)}>
                {list.map((e) => (
                  <option key={e.id} value={e.id}>
                    {l(e.title)} — {eventTime(e.startsAt, lang)}
                  </option>
                ))}
              </select>
            </label>
            <div role="radiogroup" aria-label={t('scan.gate')} className={o.gates}>
              <span>{t('scan.gate')}</span>
              {venue?.gates.map((g) => (
                <button key={g} role="radio" aria-checked={gate === g} onClick={() => setGate(g)} className="ltr">
                  {g}
                </button>
              ))}
            </div>
          </div>

          <form className={o.scanForm} onSubmit={submit}>
            <label className="sr-only" htmlFor="scan-in">
              {t('scan.input')}
            </label>
            <input id="scan-in" ref={input} autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder={t('scan.input')} dir="ltr" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
            <Button type="submit" size="lg" loading={busy} disabled={!value.trim()}>
              <Icon name="qr" size={20} /> {t('scan.go')}
            </Button>
          </form>
          {err && (
            <p className={p.formError} role="alert">
              {err}
            </p>
          )}

          <div className={`${o.result} ${res ? o['res_' + res.tone] : o.res_idle}`} role="status" aria-live="assertive" key={shown?.n ?? 0}>
            {shown && res ? (
              <>
                <span className={o.resIcon}>
                  <Icon name={res.icon} size={56} />
                </span>
                <div>
                  <b>{t(`scan.result.${shown.result}`)}</b>
                  <p>{t(`scan.result.${shown.result}.body`)}</p>
                  {shown.ticket && (
                    <p className={o.resTicket}>
                      {shown.ticket.holderName} · {shown.ticket.seat ? shown.ticket.seat.split('.')[1] : t('ticket.standing')} · {l(shown.ticket.sectionName)} · {t('ticket.gate')} <span className="ltr">{shown.ticket.gate}</span>
                    </p>
                  )}
                </div>
              </>
            ) : (
              <>
                <span className={o.resIcon}>
                  <Icon name="qr" size={48} />
                </span>
                <div>
                  <b>{t('scan.ready')}</b>
                  <p>{t('scan.ready.body')}</p>
                </div>
              </>
            )}
          </div>

          <section className={p.card} aria-labelledby="scan-sim">
            <h2 id="scan-sim">{t('scan.simulate')}</h2>
            <p className={p.muted}>{t('scan.simulate.help')}</p>
            <div className={o.sims}>
              {sims.map((s) => (
                <Button key={s.key} variant="outline" size="sm" disabled={!s.ticket || busy || !gate} onClick={() => s.run(s.ticket ?? undefined)} title={!s.ticket ? t('scan.sim.none') : undefined}>
                  <Icon name={s.icon} size={16} /> {t(`scan.sim.${s.key}`)}
                </Button>
              ))}
            </div>
          </section>

          <section className={p.card} aria-labelledby="scan-cnt">
            <h2 id="scan-cnt">{t('scan.counters')}</h2>
            {checkins.data ? (
              <>
                <p className={o.total}>
                  <b className="num">{checkins.data.total}</b> / <span className="num">{checkins.data.sold}</span> {t('scan.checkedIn')}
                </p>
                <ul className={o.gateCounts}>
                  {checkins.data.byGate.map((g) => (
                    <li key={g.gate} className={g.gate === gate ? o.gateOn : ''}>
                      <small>
                        {t('scan.gate')} <span className="ltr">{g.gate}</span>
                      </small>
                      <b className="num">{g.count}</b>
                    </li>
                  ))}
                </ul>
                <h3 className={o.h3}>{t('scan.last')}</h3>
                {checkins.data.last.length === 0 ? (
                  <p className={p.muted}>{t('scan.last.none')}</p>
                ) : (
                  <ul className={o.log}>
                    {checkins.data.last.map((s) => {
                      const r = RESULTS[s.result];
                      return (
                        <li key={s.id} className={o['log_' + r.tone]}>
                          <Icon name={r.icon} size={18} />
                          <b>{t(`scan.result.${s.result}`)}</b>
                          <span>{s.holderName ?? <span className="ltr">{s.code ?? '—'}</span>}</span>
                          <small className="num">
                            {t('scan.gate')} <span className="ltr">{s.gate}</span> · {eventTime(s.at, lang)}
                          </small>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            ) : (
              <Skeleton h={100} r={14} />
            )}
          </section>
        </>
      )}
    </div>
  );
}
