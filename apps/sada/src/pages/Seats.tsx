import type { ApiError } from '@pf/core/http';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api/services';
import { missingCompanions, orphanSeats, type Inventory } from '../api/seats';
import type { BestResult, EventDetail, GaPick, Group, Hold, HoldWarning, SeatState } from '../api/types';
import { getVenue, locateSeat, sectionOf, type Seat } from '../api/venues';
import { Icon } from '../components/Icon';
import { Button, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { dateTime, errText } from '../lib/fmt';
import { serverNow } from '../lib/serverClock';
import { BestPanel } from '../seatmap/BestPanel';
import { GaPanel } from '../seatmap/GaPanel';
import { buyerItems } from '../seatmap/items';
import { Legend } from '../seatmap/Legend';
import { ListPicker } from '../seatmap/ListPicker';
import { SectionView, type SeatVis } from '../seatmap/SectionView';
import { Tray, type Notice, type TrayLine } from '../seatmap/Tray';
import { VenueOverview } from '../seatmap/VenueOverview';
import { checkout, useCheckout } from '../state/checkout';
import { useRequireUser } from '../state/guard';
import p from './pages.module.css';
import s from './seats.module.css';

const NONE: string[] = [];
const NOSET: ReadonlySet<string> = new Set();

/** Guards first (sign-in, role, sale status, the queue for hot events), then the picker itself. */
export default function Seats({ params }: { params: { slug: string } }) {
  const { t } = useI18n();
  const user = useRequireUser(`/events/${params.slug}/seats`);
  const evq = useQuery(`event:${params.slug}`, () => api.events.get(params.slug), { staleMs: 10_000 });
  const event = evq.data;
  usePageMeta(t('seats.title'), t('app.name'));

  const fan = user?.role === 'fan';
  // hot events: the seat map opens only when the visitor's turn in the queue has come
  const gate = useQuery(fan && event?.hot && event.status === 'on_sale' ? `gate:${event.id}` : null, () => api.events.queue(event!.id), { staleMs: 0 });
  // only the real "no turn yet" outcomes send the visitor back to the queue; a network error keeps their place and offers a retry
  const gateCode = gate.status === 'error' ? gate.error?.code : undefined;
  const gateNoTurn = gate.status === 'error' && (gateCode === 'NOT_IN_QUEUE' || gateCode === 'QUEUE_REQUIRED' || gateCode === 'QUEUE_NOT_READY' || gate.error?.status === 404 || gate.error?.status === 403);
  const gateFailed = gate.status === 'error' && !gateNoTurn;
  const needQueue = !!event?.hot && event.status === 'on_sale' && (gateNoTurn || (gate.status === 'success' && gate.data!.status !== 'ready'));
  useEffect(() => {
    if (needQueue) {
      toast(t('err.QUEUE_REQUIRED'), { tone: 'info' });
      navigate(`/events/${params.slug}/queue`, { replace: true });
    }
  }, [needQueue, params.slug, t]);

  if (!user) return null;
  if (!fan)
    return (
      <div className={`container ${p.page}`}>
        <EmptyState art={<Icon name="users" size={64} />} title={t('seats.fanOnly.title')} body={t('seats.fanOnly.body')} action={<Button onClick={() => navigate('/account')}>{t('nav.account')}</Button>} />
      </div>
    );
  if (evq.status === 'error')
    return (
      <div className={`container ${p.page}`}>
        <ErrorState error={evq.error} onRetry={evq.refetch} />
      </div>
    );
  if (event?.hot && event.status === 'on_sale' && gateFailed)
    return (
      <div className={`container ${p.page}`}>
        <EmptyState art={<Icon name="alert" size={64} />} title={t('seats.gate.error')} action={<Button onClick={gate.refetch}>{t('common.retry')}</Button>} />
      </div>
    );
  if (!event || (event.hot && event.status === 'on_sale' && (gate.status === 'loading' || needQueue)))
    return (
      <div className={`container ${s.page}`} aria-busy="true">
        <Skeleton w="40%" h={30} r={10} />
        <Skeleton h={380} r={20} />
      </div>
    );
  if (event.status !== 'on_sale' || event.ended)
    return (
      <div className={`container ${p.page}`}>
        <EmptyState
          art={<Icon name="lock" size={64} />}
          title={event.ended ? t('ribbon.ended') : t(`status.${event.status}`)}
          body={t('seats.closed')}
          action={<Button onClick={() => navigate(`/events/${event.slug}`)}>{t('queue.backEvent')}</Button>}
        />
      </div>
    );
  return <SeatPicker event={event} userId={user.id} />;
}

function SeatPicker({ event, userId }: { event: EventDetail; userId: string }) {
  const { t, l, lang } = useI18n();
  const venue = useMemo(() => getVenue(event.venue.id)!, [event.venue.id]);
  const draft = useCheckout();
  const mine = draft.eventId === event.id;
  const group: Group = mine ? draft.group : 'adults';
  const selSeats = mine ? draft.seats : NONE;
  const selGa = mine ? draft.ga : null;
  const selected = useMemo(() => new Set(selSeats), [selSeats]);
  const count = selGa ? selGa.qty : selSeats.length;
  const max = event.maxPerOrder;

  useEffect(() => {
    if (!mine) checkout.set({ eventId: event.id, seats: [], ga: null, holdId: null, promo: '', group: 'adults' });
  }, [mine, event.id]);

  const [chosen, setChosen] = useState(() => mine && (draft.seats.length > 0 || !!draft.ga || !!draft.holdId));
  const [secId, setSecId] = useState<string | null>(null);
  const [fromKey, setFromKey] = useState(false);
  const [hold, setHold] = useState<Hold | null>(null);
  const [expired, setExpired] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [holdWarn, setHoldWarn] = useState<HoldWarning | null>(null);
  const [busy, setBusy] = useState(false);
  const [suggest, setSuggest] = useState<BestResult | null>(null);
  const [taken, setTaken] = useState<ReadonlySet<string>>(NOSET);
  const [warnRefs, setWarnRefs] = useState<ReadonlySet<string>>(NOSET);
  const [flash, setFlash] = useState<ReadonlySet<number>>(new Set());
  const [announce, setAnnounce] = useState('');
  const flashTimer = useRef(0);
  const inflight = useRef(false);
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  const sec = secId ? sectionOf(venue, secId) : undefined;
  const tierOfSec = (id: string) => event.tiers.find((x) => x.sections.includes(id));

  /* ───── live data ───── */
  const av = useQuery(`avail:${event.id}`, () => api.events.availability(event.id), { staleMs: 5000, refetchMs: 10_000 });
  const statesQ = useQuery(sec && sec.kind === 'seats' ? `seats:${event.id}:${sec.id}:${userId}` : null, () => api.events.seats(event.id, sec!.id), { staleMs: 0, refetchMs: 5000 });
  const states = statesQ.data?.sectionId === sec?.id ? (statesQ.data?.states ?? null) : null;

  // restore an active hold after a reload or after coming back from the checkout
  useEffect(() => {
    const id = mine ? draft.holdId : null;
    if (!id || hold?.id === id) return;
    api.holds
      .get(id)
      .then((h) => {
        if (h.eventId !== event.id || h.expiresAt <= serverNow()) return checkout.set({ holdId: null });
        setHold(h);
        if (!draft.seats.length && !draft.ga) checkout.set({ seats: h.seats, ga: h.ga, group: h.group });
        setChosen(true);
      })
      .catch((e: ApiError) => {
        // a gone hold is forgotten; a network blip keeps the draft so the next attempt can still restore it
        if (e.status === 410 || e.status === 404 || e.status === 403 || e.code === 'HOLD_EXPIRED' || e.code === 'HOLD_NOT_FOUND') checkout.set({ holdId: null });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine, draft.holdId]);

  // a persisted draft can name seats that no longer exist in this venue: drop them at once
  useEffect(() => {
    if (!mine) return;
    const ok = selSeats.filter((r) => locateSeat(venue, r));
    if (ok.length !== selSeats.length) checkout.set({ seats: ok });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine, venue]);

  // seats that changed under us: pulse them, and on EVERY load drop my picks in this section that are now sold or held by others
  const prev = useRef<{ id: string; s: string } | null>(null);
  useEffect(() => {
    if (!sec || !states) return;
    const before = prev.current;
    prev.current = { id: sec.id, s: states };
    setTaken(NOSET);
    const lost = selSeats.filter((r) => {
      const loc = locateSeat(venue, r);
      return !!loc && loc.section.id === sec.id && (states[loc.idx] === 's' || states[loc.idx] === 'h');
    });
    if (lost.length) {
      checkout.set({ seats: selSeats.filter((r) => !lost.includes(r)) });
      setNotice({ tone: 'danger', text: t('seats.lost', { n: lost.length }) });
    }
    if (!before || before.id !== sec.id || before.s === states) return;
    const seats = [...before.s].map((c, i) => (c !== states[i] ? i : -1)).filter((i) => i >= 0);
    if (!seats.length) return;
    setFlash(new Set(seats));
    setAnnounce(t('seats.changed', { n: seats.length }));
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(new Set()), 1300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [states, sec?.id]);

  /* ───── selection ───── */
  const setSel = (seats: string[], ga: GaPick | null = null) => {
    checkout.set({ eventId: event.id, seats, ga });
    setSuggest(null);
    setNotice(null);
    setHoldWarn(null);
    setWarnRefs(NOSET);
    setExpired(false);
  };
  const addRef = (ref: string, secDef: { audience: string }) => {
    if (secDef.audience === 'families' && group !== 'families') return toast(t('map.familyOnly'), { tone: 'info' });
    if (selSeats.length + 1 > max) return toast(t('tray.max', { n: max }), { tone: 'err' });
    if (selGa) toast(t('ga.mixed'), { tone: 'info' });
    setSel([...selSeats, ref]);
  };
  const toggleSeat = (seat: Seat, vis: SeatVis) => {
    if (!sec) return;
    if (vis === 's' || vis === 'u') return toast(t('seat.soldMsg'), { tone: 'info' });
    if (vis === 'h') return toast(t('seat.heldMsg'), { tone: 'info' });
    if (vis === 'm') return setSel(selSeats.filter((r) => r !== seat.ref));
    addRef(seat.ref, sec);
  };
  const toggleRef = (ref: string, available: boolean) => {
    if (selected.has(ref)) return setSel(selSeats.filter((r) => r !== ref));
    const loc = locateSeat(venue, ref);
    if (!available) return toast(t('seat.soldMsg'), { tone: 'info' });
    if (loc) addRef(ref, loc.section);
  };
  const remove = (ref: string) => (ref === 'ga' ? setSel(selSeats, null) : setSel(selSeats.filter((r) => r !== ref)));
  const setGa = (g: GaPick | null) => {
    if (g && selSeats.length) toast(t('ga.mixedSeats'), { tone: 'info' });
    setSel(g ? [] : selSeats, g);
  };

  const changeGroup = (g: Group) => {
    checkout.set({ eventId: event.id, group: g });
    setSuggest(null);
    setChosen(true);
    if (g === 'adults') {
      const kept = selSeats.filter((r) => locateSeat(venue, r)?.section.audience !== 'families');
      if (kept.length !== selSeats.length) {
        toast(t('group.removedFamily', { n: selSeats.length - kept.length }), { tone: 'info' });
        checkout.set({ seats: kept });
      }
      if (selGa && sectionOf(venue, selGa.sectionId)?.audience === 'families') checkout.set({ ga: null });
      if (sec?.audience === 'families') setSecId(null);
    }
  };

  /* ───── best available ───── */
  const acceptBest = (r: BestResult) => {
    setSel(r.seats, r.ga);
    setSecId(r.sectionId);
    setSuggest(null);
    toast(t('best.accepted'));
  };
  const showBest = (r: BestResult) => setSecId(r.sectionId);
  const suggested = useMemo(() => (suggest && suggest.sectionId === sec?.id ? new Set(suggest.seats) : NOSET), [suggest, sec]);

  /* ───── tray model ───── */
  const lines = useMemo(() => {
    const by = new Map<string, TrayLine>();
    for (const ref of selSeats) {
      const loc = locateSeat(venue, ref);
      const tier = loc && event.tiers.find((x) => x.sections.includes(loc.section.id));
      if (!tier) continue;
      const ln = by.get(tier.id) ?? { tier, refs: [], count: 0, amount: 0 };
      ln.refs.push(ref);
      ln.count++;
      ln.amount += tier.price;
      by.set(tier.id, ln);
    }
    const out = [...by.values()].sort((a, b) => a.tier.n - b.tier.n);
    if (selGa) {
      const gs = sectionOf(venue, selGa.sectionId);
      const tier = event.tiers.find((x) => x.sections.includes(selGa.sectionId));
      if (gs && tier) out.push({ tier, refs: [], ga: { name: l(gs.name), qty: selGa.qty }, count: selGa.qty, amount: tier.price * selGa.qty });
    }
    return out;
  }, [selSeats, selGa, venue, event.tiers, l]);
  const subtotal = lines.reduce((a, x) => a + x.amount, 0);
  const describe = (ref: string) => {
    const loc = locateSeat(venue, ref);
    return { main: loc ? `${loc.row}-${loc.n}` : ref, sec: loc ? l(loc.section.name) : '' };
  };

  // gentle hints computed locally from the open section; the server re-checks everything on hold
  const inv: Inventory = useMemo(() => ({ state: (sid, idx) => (sec && sid === sec.id && states ? ((states[idx] as SeatState) ?? 'f') : 'f') }), [sec, states]);
  const orphans = useMemo(() => (sec && sec.kind === 'seats' && states ? orphanSeats(venue, inv, selSeats.filter((r) => r.startsWith(`${sec.id}.`))) : []), [sec, states, venue, inv, selSeats]);
  const lonely = useMemo(() => missingCompanions(venue, selSeats), [venue, selSeats]);
  const warnSet = useMemo(() => new Set([...orphans, ...lonely, ...warnRefs, ...(holdWarn?.seats ?? [])]), [orphans, lonely, warnRefs, holdWarn]);
  const orphanText = orphans.length || holdWarn ? t('tray.orphan', { seats: [...new Set([...orphans, ...(holdWarn?.seats ?? [])])].map((r) => describe(r).main).join(lang === 'ar' ? '، ' : ', ') }) : null;
  const holdMatches = !!hold && hold.group === group && hold.ga?.sectionId === selGa?.sectionId && hold.ga?.qty === selGa?.qty && hold.seats.length === selSeats.length && hold.seats.every((r) => selected.has(r));

  /* ───── hold ───── */
  // the selection moved away from the hold: give the server hold back instead of leaving it (and a stale timer) behind
  useEffect(() => {
    if (!hold || holdMatches || busy) return;
    const id = hold.id;
    setHold(null);
    if (checkout.get().holdId === id) checkout.set({ holdId: null });
    api.holds.release(id).catch(() => null);
    invalidate(`seats:${event.id}`);
    invalidate(`avail:${event.id}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hold, holdMatches, busy]);
  const fail = (e: unknown) => {
    const err = e as ApiError;
    const d = err.details ?? {};
    switch (err.code) {
      case 'SEAT_TAKEN': {
        const refs = (d.taken ?? '').split(',').filter(Boolean);
        setTaken(new Set(refs));
        checkout.set({ seats: selSeats.filter((r) => !refs.includes(r)) });
        invalidate(`seats:${event.id}`);
        invalidate(`avail:${event.id}`);
        return setNotice({ tone: 'danger', text: t('hold.err.taken', { n: refs.length, seats: refs.map((r) => describe(r).main).join(lang === 'ar' ? '، ' : ', ') }) });
      }
      case 'FAMILY_ONLY':
        return setNotice({ tone: 'warn', text: t('err.FAMILY_ONLY'), action: { label: t('group.switchFamilies'), run: () => changeGroup('families') } });
      case 'NEEDS_COMPANION':
        setWarnRefs(new Set((d.seat ?? '').split(',')));
        return setNotice({ tone: 'warn', text: t('err.NEEDS_COMPANION') });
      case 'MAX_SEATS':
        return setNotice({ tone: 'danger', text: d.owned ? t('err.MAX_SEATS.owned', { limit: d.limit ?? d.max ?? '12', owned: d.owned }) : t('tray.max', { n: Number(d.max ?? max) }) });
      case 'QUEUE_REQUIRED':
        toast(t('err.QUEUE_REQUIRED'), { tone: 'info' });
        return navigate(`/events/${event.slug}/queue`);
      default:
        return setNotice({ tone: 'danger', text: errText(err, t) });
    }
  };
  const proceed = async () => {
    if (!count || inflight.current) return;
    inflight.current = true;
    setBusy(true);
    setNotice(null);
    try {
      if (hold && holdMatches && hold.expiresAt > serverNow()) return navigate(`/checkout/${hold.id}`);
      const h = await api.holds.create({ eventId: event.id, seats: selGa ? [] : selSeats, ga: selGa, group });
      setHold(h);
      setExpired(false);
      checkout.set({ holdId: h.id });
      invalidate(`seats:${event.id}`);
      invalidate(`avail:${event.id}`);
      if (h.warnings.length) {
        setHoldWarn(h.warnings[0]);
        setNotice({ tone: 'info', text: t('hold.created'), action: { label: t('tray.continueAnyway'), run: () => navigate(`/checkout/${h.id}`) } });
        return;
      }
      navigate(`/checkout/${h.id}`);
    } catch (e) {
      fail(e);
    } finally {
      inflight.current = false;
      setBusy(false);
    }
  };
  const release = async () => {
    if (!hold) return;
    await api.holds.release(hold.id).catch(() => null);
    setHold(null);
    checkout.set({ holdId: null });
    invalidate(`seats:${event.id}`);
    invalidate(`avail:${event.id}`);
    toast(t('hold.released'));
  };
  const onExpire = () => {
    setHold(null);
    setExpired(true);
    checkout.set({ holdId: null });
    invalidate(`seats:${event.id}`);
    invalidate(`avail:${event.id}`);
    setNotice({ tone: 'warn', text: t('hold.expired') });
  };

  const items = useMemo(() => buyerItems(event, venue, av.data, group, t, l, lang), [event, venue, av.data, group, t, l, lang]);
  const tier = sec ? tierOfSec(sec.id) : undefined;
  const openSection = (id: string) => {
    setFromKey(document.activeElement?.tagName === 'g' || document.activeElement?.getAttribute('role') === 'button');
    setSecId(id);
  };
  const free = sec ? (av.data?.sections.find((x) => x.id === sec.id)?.free ?? sec.capacity) : 0;

  return (
    <div className={`container ${s.page}`}>
      <header className={s.head}>
        <Link to={`/events/${event.slug}`} className={p.back}>
          <Icon name="chevron-start" size={18} /> {l(event.title)}
        </Link>
        <h1>{t('seats.title')}</h1>
        <p className={p.muted}>
          {l(event.venue.name)} · <span className="num">{dateTime(event.startsAt, lang)}</span>
        </p>
      </header>

      {!chosen ? (
        <section className={s.groupPick} aria-labelledby="gp-h">
          <h2 id="gp-h">{t('group.title')}</h2>
          <p className={p.muted}>{t('group.sub')}</p>
          <div className={s.groupCards}>
            {(['families', 'adults'] as const).map((g) => (
              <button key={g} className={s.groupCard} onClick={() => changeGroup(g)}>
                <i>
                  <Icon name={g === 'families' ? 'child' : 'users'} size={28} />
                </i>
                <b>{t(`group.${g}`)}</b>
                <span>{t(`group.${g}.body`)}</span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <>
          <div className={s.groupBar} role="radiogroup" aria-label={t('group.title')}>
            {(['families', 'adults'] as const).map((g) => (
              <button key={g} role="radio" aria-checked={group === g} onClick={() => changeGroup(g)}>
                <Icon name={g === 'families' ? 'child' : 'users'} size={18} /> {t(`group.${g}`)}
              </button>
            ))}
            <span>{group === 'adults' ? t('group.adults.note') : t('group.families.note')}</span>
          </div>

          <div className={s.layout}>
            <div className={s.mapCol}>
              <nav className={s.crumbs} aria-label={t('map.breadcrumb')}>
                <button onClick={() => setSecId(null)} aria-current={sec ? undefined : 'page'} disabled={!sec}>
                  <Icon name="map" size={16} /> {l(venue.name)}
                </button>
                {sec && (
                  <>
                    <Icon name="chevron-end" size={14} />
                    <span aria-current="page">{l(sec.name)}</span>
                    {tier && (
                      <span className={s.tierTag} style={{ ['--tc' as string]: `var(--tier-${tier.n})` }}>
                        {t('map.tierN', { n: tier.n })}
                      </span>
                    )}
                    <Button size="sm" variant="outline" onClick={() => setSecId(null)} className={s.backBtn}>
                      <Icon name="arrow-start" size={16} /> {t('map.backOverview')}
                    </Button>
                  </>
                )}
              </nav>

              {!sec ? (
                <>
                  <VenueOverview
                    venue={venue}
                    items={items}
                    onPick={openSection}
                    onBlocked={(_id, why) => toast(why, { tone: 'info' })}
                    activeId={suggest?.sectionId}
                    label={t('map.overview.label', { name: l(venue.name) })}
                  />
                  <p className={p.muted}>
                    <Icon name="info" size={16} style={{ display: 'inline', verticalAlign: '-3px' }} /> {t('map.overview.help')}
                  </p>
                  <ul className={s.tiers} aria-label={t('map.legend')}>
                    {event.tiers.map((x) => (
                      <li key={x.id}>
                        <span className={s.tierDot} style={{ ['--tc' as string]: `var(--tier-${x.n})` }}>
                          {x.n}
                        </span>
                        <span>
                          {l(x.name)}
                          <small className="num">
                            {x.price} {t('common.sar')}
                          </small>
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : sec.kind === 'ga' && tier ? (
                <GaPanel event={event} sec={sec} tier={tier} free={free} current={selGa} onSet={setGa} />
              ) : states ? (
                <>
                  <SectionView
                    venue={venue}
                    sec={sec}
                    states={states}
                    selected={selected}
                    suggested={suggested}
                    warn={warnSet}
                    taken={taken}
                    flash={flash}
                    price={tier?.price}
                    onToggle={toggleSeat}
                    onEscape={() => setSecId(null)}
                    focusOnMount={fromKey}
                  />
                  <p className={s.live}>{t('map.live')}</p>
                  <p className="sr-only" role="status" aria-live="polite">
                    {announce}
                  </p>
                  <Legend />
                  <p className={p.muted}>{t('map.section.help')}</p>
                </>
              ) : statesQ.status === 'error' ? (
                <ErrorState error={statesQ.error} onRetry={statesQ.refetch} />
              ) : (
                <Skeleton h={420} r={20} />
              )}

              <ListPicker event={event} venue={venue} group={group} userId={userId} selected={selected} ga={selGa} onToggle={toggleRef} onSetGa={setGa} />
            </div>

            <aside className={s.side} aria-label={t('tray.title')}>
              <BestPanel event={event} venue={venue} group={group} result={suggest} onResult={setSuggest} onAccept={acceptBest} onShow={showBest} />
              <Tray
                lines={lines}
                count={count}
                max={max}
                subtotal={subtotal}
                hold={holdMatches ? hold : null}
                expired={expired}
                onExpire={onExpire}
                onRelease={release}
                onProceed={proceed}
                busy={busy}
                notice={notice}
                suggestion={orphanText}
                blockReason={lonely.length ? t('tray.companion') : null}
                onRemove={remove}
                onClear={() => setSel([], null)}
                describe={describe}
              />
            </aside>
          </div>
        </>
      )}
    </div>
  );
}

