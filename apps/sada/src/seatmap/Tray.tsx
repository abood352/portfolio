import { sar } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useEffect, useRef, useState } from 'react';
import type { Hold, Tier } from '../api/types';
import { Icon } from '../components/Icon';
import { HoldTimer } from '../components/Timers';
import { Button } from '../components/ui';
import p from './panels.module.css';

export interface TrayLine {
  tier: Tier;
  refs: string[];
  /** standing places in a zone (no seat refs) */
  ga?: { name: string; qty: number };
  count: number;
  amount: number;
}
export interface Notice {
  tone: 'danger' | 'warn' | 'info';
  text: string;
  action?: { label: string; run: () => void };
}

/**
 * The selection: seats grouped by price tier, the subtotal, gentle suggestions and the hold countdown once seats are held.
 * Side panel on desktop; on mobile a bar at the bottom that opens into a sheet.
 */
export function Tray({
  lines,
  count,
  max,
  subtotal,
  hold,
  onExpire,
  onRelease,
  onProceed,
  busy,
  notice,
  suggestion,
  blockReason,
  onRemove,
  onClear,
  describe,
  expired,
}: {
  lines: TrayLine[];
  count: number;
  max: number;
  subtotal: number;
  hold: Hold | null;
  onExpire: () => void;
  onRelease: () => void;
  onProceed: () => void;
  busy: boolean;
  notice: Notice | null;
  suggestion: string | null;
  blockReason: string | null;
  onRemove: (ref: string) => void;
  onClear: () => void;
  describe: (ref: string) => { main: string; sec: string };
  expired: boolean;
}) {
  const { t, l, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const empty = count === 0;
  const bodyRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  // the mobile sheet: focus moves into it when it opens and back to the toggle when it closes
  useEffect(() => {
    if (open) bodyRef.current?.focus();
    else if (wasOpen.current) toggleRef.current?.focus();
    wasOpen.current = open;
  }, [open]);
  return (
    <section
      className={`${p.tray} ${open ? p.trayOpen : ''}`}
      aria-label={t('tray.title')}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <div className={p.trayBody} id="tray-body" ref={bodyRef} role={open ? 'region' : undefined} aria-label={open ? t('tray.details') : undefined} tabIndex={open ? -1 : undefined}>
        <div className={p.trayHead}>
          <h2>{t('tray.title')}</h2>
          <span className={p.counter} aria-live="polite">
            <b className="num">{count}</b>/<span className="num">{max}</span> · {t('unit.tickets', { n: count })}
          </span>
        </div>

        {hold && !expired && (
          <div className={p.holdBar}>
            <HoldTimer expiresAt={hold.expiresAt} onExpire={onExpire} />
            <div>
              <b>{t('hold.held')}</b>
              <span>{t('hold.heldBody')}</span>
            </div>
            <button className={p.linkBtn} onClick={onRelease}>
              {t('hold.release')}
            </button>
          </div>
        )}

        {empty ? (
          <p className={p.trayEmpty}>
            <Icon name="map" size={22} /> {t('tray.empty')}
          </p>
        ) : (
          <ul className={p.lines}>
            {lines.map((ln) => (
              <li key={ln.tier.id + (ln.ga ? 'g' : '')}>
                <div className={p.lineHead}>
                  <span className={p.tierDot} style={{ ['--tc' as string]: `var(--tier-${ln.tier.n})` }}>
                    {ln.tier.n}
                  </span>
                  <b>{l(ln.tier.name)}</b>
                  <span className={`num ${p.lineAmount}`}>
                    {ln.count} × {sar(ln.tier.price, lang)} = <b>{sar(ln.amount, lang)}</b>
                  </span>
                </div>
                {ln.ga ? (
                  <p className={p.gaLine}>
                    <Icon name="users" size={16} /> {ln.ga.name} · {t('unit.places', { n: ln.ga.qty })}
                    <button className={p.linkBtn} onClick={() => onRemove('ga')} aria-label={`${t('common.delete')} ${ln.ga.name}`}>
                      {t('common.delete')}
                    </button>
                  </p>
                ) : (
                  <ul className={p.seatChips}>
                    {ln.refs.map((r) => {
                      const d = describe(r);
                      return (
                        <li key={r}>
                          <span>
                            <b className="ltr num">{d.main}</b>
                            <small>{d.sec}</small>
                          </span>
                          <button onClick={() => onRemove(r)} aria-label={`${t('common.delete')} ${d.sec} ${d.main}`}>
                            <Icon name="x" size={14} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}

        <div role="alert">
          {notice && (
            <p className={`${p.note} ${p['note_' + notice.tone]}`}>
              <Icon name={notice.tone === 'info' ? 'info' : 'alert'} size={18} />
              <span>
                {notice.text}
                {notice.action && (
                  <>
                    {' '}
                    <button className={p.linkBtn} onClick={notice.action.run}>
                      {notice.action.label}
                    </button>
                  </>
                )}
              </span>
            </p>
          )}
        </div>
        {suggestion && (
          <p className={`${p.note} ${p.note_info}`}>
            <Icon name="sparkle" size={18} /> <span>{suggestion}</span>
          </p>
        )}
        {blockReason && (
          <p className={`${p.note} ${p.note_warn}`}>
            <Icon name="child" size={18} /> <span>{blockReason}</span>
          </p>
        )}
        {!empty && (
          <button className={p.linkBtn} onClick={onClear}>
            {t('tray.clear')}
          </button>
        )}
      </div>

      <div className={p.trayBar}>
        <button ref={toggleRef} className={p.trayToggle} aria-expanded={open} aria-controls="tray-body" onClick={() => setOpen((o) => !o)}>
          <span className={p.trayCount}>
            <b className="num">{count}</b>
            <span>{t('unit.tickets', { n: count })}</span>
          </span>
          <b className={`num ${p.traySum}`}>{sar(subtotal, lang)}</b>
          <Icon name="chevron-up" size={18} className={open ? p.down : ''} />
        </button>
        <div className={p.traySub}>
          <span>{t('tray.subtotal')}</span>
          <b className="num">{sar(subtotal, lang)}</b>
        </div>
        <Button size="lg" onClick={onProceed} loading={busy} disabled={empty || !!blockReason} className={p.proceed}>
          {t('tray.proceed')} <Icon name="arrow-end" size={18} />
        </Button>
      </div>
      <p className={p.finePrint}>{t('tray.feeNote')}</p>
    </section>
  );
}
