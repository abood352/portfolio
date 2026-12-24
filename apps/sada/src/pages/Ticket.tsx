import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { Link, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useMemo, useState } from 'react';
import { api } from '../api/services';
import { qrFor, qrMatrix, qrSecondsLeft } from '../api/qr';
import { Icon } from '../components/Icon';
import { Ring } from '../components/Timers';
import { Button, Dialog, EmptyState, ErrorState, Field, Skeleton } from '../components/ui';
import { copyText, downloadIcs } from '../lib/files';
import { dayLabel, errText, eventLong, eventTime } from '../lib/fmt';
import { useNow } from '../lib/hooks';
import { useRequireUser } from '../state/guard';
import p from './pages.module.css';
import k from './tickets.module.css';

function Qr({ payload, label }: { payload: string; label: string }) {
  const d = useMemo(() => {
    const m = qrMatrix(payload);
    let s = '';
    m.forEach((row, y) => row.forEach((on, x) => on && (s += `M${x} ${y}h1v1h-1z`)));
    return s;
  }, [payload]);
  return (
    <svg className={k.qr} viewBox="-1 -1 27 27" shapeRendering="crispEdges" role="img" aria-label={label}>
      <path d={d} fill="currentColor" />
    </svg>
  );
}

/** The wallet-style ticket: a QR that changes every 30 seconds, so a screenshot of it is useless at the gate. */
export default function Ticket({ params }: { params: { id: string } }) {
  const { t, l, lang } = useI18n();
  const user = useRequireUser(`/tickets/${params.id}`);
  const q = useQuery(user ? `ticket:${params.id}` : null, () => api.tickets.get(params.id), { staleMs: 3000, refetchMs: 20_000 });
  const now = useNow(1000);
  const [dlg, setDlg] = useState(false);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  usePageMeta(t('ticket.title'), t('app.name'));
  if (!user) return null;
  if (q.status === 'error')
    return (
      <div className={p.mid}>
        {q.error?.status === 404 ? <EmptyState art={<Icon name="qr" size={64} />} title={t('ticket.notFound')} action={<Link to="/tickets" className={p.chip}>{t('nav.tickets')}</Link>} /> : <ErrorState error={q.error} onRetry={q.refetch} />}
      </div>
    );
  const tk = q.data;
  if (!tk)
    return (
      <div className={p.mid} aria-busy="true">
        <Skeleton h={520} r={0} />
      </div>
    );

  const live = tk.status === 'valid' && !tk.event.ended;
  const payload = qrFor(tk, now);
  const left = qrSecondsLeft(now);
  const doors = Date.parse(tk.event.doorsAt);
  const ready = live && doors - now <= 3 * 3600e3;

  const send = async () => {
    setBusy(true);
    setErr('');
    try {
      await api.tickets.transfer(tk.id, { phone, name: name.trim() });
      invalidate('');
      toast(t('transfer.sent'));
      setDlg(false);
      setPhone('');
      setName('');
    } catch (e) {
      setErr(errText(e, t));
    } finally {
      setBusy(false);
    }
  };
  const cancel = async () => {
    if (!tk.transfer || busy) return;
    setBusy(true);
    try {
      await api.transfers.cancel(tk.transfer.id);
      invalidate('');
      toast(t('transfer.done.cancel'));
    } catch (e) {
      toast(errText(e, t), { tone: 'err' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={k.wallet}>
      <div className={p.row} style={{ width: 'min(100%, 400px)', justifyContent: 'space-between' }}>
        <Link to="/tickets" className={p.back}>
          <Icon name="chevron-start" size={18} /> {t('nav.tickets')}
        </Link>
        {!tk.transferredFrom && (
          <Link to={`/orders/${tk.orderId}`} className={p.back}>
            {t('ticket.order')} <Icon name="chevron-end" size={18} />
          </Link>
        )}
      </div>

      <article className={k.pass} aria-label={l(tk.event.title)}>
        <div className={k.passTop}>
          <small>{t(`cat.${tk.event.category}`)}</small>
          <h1>{l(tk.event.title)}</h1>
          <p>
            {l(tk.event.venue.name)} · {t(`city.${tk.event.city}`)}
          </p>
        </div>
        {tk.transfer && (
          <div className={k.banner} role="status">
            <Icon name="repeat" size={18} /> {t('ticket.transferTo', { name: tk.transfer.toName })}
          </div>
        )}
        {tk.status !== 'valid' && (
          <div className={k.banner} role="status">
            <Icon name={tk.status === 'used' ? 'check' : 'return'} size={18} /> {t(`ticket.status.${tk.status}`)}
          </div>
        )}
        <dl className={k.facts}>
          <div className={k.wide}>
            <dt>{t('event.date')}</dt>
            <dd>
              {dayLabel(tk.event.startsAt, lang, t)} · {eventLong(tk.event.startsAt, lang)} · <span className="num">{eventTime(tk.event.startsAt, lang)}</span>
            </dd>
          </div>
          <div>
            <dt>{t('ticket.gate')}</dt>
            <dd dir="auto">
              <bdi>{tk.gate}</bdi>
            </dd>
          </div>
          <div>
            <dt>{t('ticket.row')}</dt>
            <dd>{tk.seat?.row ?? '-'}</dd>
          </div>
          <div>
            <dt>{t('ticket.seat')}</dt>
            <dd className={`num ${k.seatNum}`}>{tk.seat?.n ?? '-'}</dd>
          </div>
          <div className={k.wide}>
            <dt>{t('ticket.section')}</dt>
            <dd>{l(tk.sectionName)}</dd>
          </div>
          <div className={k.wide}>
            <dt>{t('ticket.holder')}</dt>
            <dd>{tk.holderName}</dd>
          </div>
          <div className={k.wide}>
            <dt>{t('event.doors')}</dt>
            <dd className="num">{eventTime(tk.event.doorsAt, lang)}</dd>
          </div>
        </dl>
        <div className={k.tear} aria-hidden="true" />
        {tk.status === 'used' ? (
          <p className={k.usedStub}>{t('ticket.status.used')}</p>
        ) : (
        <div className={k.qrBox}>
          {ready && (
            <span className={k.ready}>
              <Icon name="door" size={14} /> {t('ticket.ready')}
            </span>
          )}
          <div className={`${k.qrWrap} ${live ? '' : k.qrDim}`} key={live ? payload : 'off'}>
            <div className={k.refresh}>
              <Qr payload={payload} label={t('ticket.qr.alt')} />
            </div>
            {!live && (
              <span className={k.qrBadge}>
                <Icon name="x" size={36} />
                {t(`ticket.status.${tk.status}`)}
              </span>
            )}
          </div>
          {live && (
            <div className={k.rotate}>
              <Ring value={left / 30} size={44} stroke={4} tone={left <= 5 ? 'warn' : 'accent'}>
                <b className="num">{left}</b>
              </Ring>
              <span>{t('ticket.rotates', { n: left })}</span>
            </div>
          )}
          <p className={k.code}>
            <span className="ltr num">{tk.code}</span>
          </p>
        </div>
        )}
      </article>

      {live && <p className={k.why}>{t('ticket.why')}</p>}
      {live && (
        <p className={k.hint}>
          <Icon name="sun" size={18} /> {t('ticket.brightness')}
        </p>
      )}

      {live && (
        <div className={k.wallets}>
          <button
            className={k.wbtn}
            onClick={() =>
              downloadIcs(`sada-${tk.event.id}.ics`, {
                title: l(tk.event.title),
                start: tk.event.startsAt,
                minutes: tk.event.durationMin,
                location: `${l(tk.event.venue.name)}، ${t(`city.${tk.event.city}`)}`,
                note: `${t('event.doors')}: ${eventTime(tk.event.doorsAt, lang)}`,
              })
            }
          >
            <Icon name="calendar" size={18} /> {t('ticket.calendar')}
          </button>
          <button
            className={k.wbtn}
            onClick={async () => {
              // no QR or ticket code: the text is safe to send to whoever is coming along
              const lines = [l(tk.event.title), `${eventLong(tk.event.startsAt, lang)} · ${eventTime(tk.event.startsAt, lang)}`, `${t('ticket.gate')}: ${tk.gate}`, tk.seat ? t('seat.rowSeat', { row: tk.seat.row, n: tk.seat.n }) : t('ticket.standing')];
              if (await copyText(lines.join('\n'))) toast(t('common.copied'));
              else toast(t('common.copyFailed'), { tone: 'err' });
            }}
          >
            <Icon name="chat" size={18} /> {t('ticket.copy')}
          </button>
        </div>
      )}

      {live && (
        <div className={k.actions}>
          {tk.transfer ? (
            <Button variant="outline" onClick={cancel} loading={busy}>
              <Icon name="x" size={16} /> {t('transfer.cancel')}
            </Button>
          ) : (
            <Button variant="outline" onClick={() => setDlg(true)}>
              <Icon name="repeat" size={16} /> {t('ticket.transfer')}
            </Button>
          )}
        </div>
      )}

      <Dialog open={dlg} onClose={() => setDlg(false)} title={t('ticket.transfer')}>
        <form
          className={k.dlg}
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          noValidate
        >
          <p className={p.muted}>{t('transfer.body')}</p>
          <Field label={t('transfer.name')} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
          <Field label={t('checkout.phone')} type="tel" inputMode="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d+\s]/g, ''))} placeholder="05XXXXXXXX" />
          {err && (
            <p className={p.formError} role="alert">
              {err}
            </p>
          )}
          <div className={p.row}>
            <Button type="submit" loading={busy} disabled={name.trim().length < 2 || phone.replace(/\D/g, '').length < 9}>
              {t('transfer.send')}
            </Button>
            <Button type="button" variant="quiet" onClick={() => setDlg(false)}>
              {t('common.cancel')}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
