import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { profile } from '../../data/profile';
import { projects } from '../../data/projects';
import { shouldIgnoreGlobalEvent } from '../../lib/overlay';
import { useStore } from '../../store/useStore';
import { EagleMark } from '../../ui/EagleMark';
import { Lattice } from '../../ui/simple/Ornaments';
import { ThemeToggle } from '../../ui/ThemeToggle';
import { AppContent, appMeta, projectKey, SYSTEM_APPS, type AppKey } from './apps';
import type { Line, TerminalApi } from './Terminal';
import styles from './desktop.module.css';

const BAR_H = 44;
/** Space kept free at the bottom for the dock; resolved from the same CSS tokens the layout uses. */
function safeBottom(): number {
  try {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;width:0;height:calc(var(--dock-h, 3.5rem) + var(--dock-gap, 1rem) * 2)';
    document.body.appendChild(probe);
    const h = probe.getBoundingClientRect().height;
    probe.remove();
    return h > 0 ? Math.ceil(h) : 96;
  } catch {
    return 96;
  }
}
const readSeen = () => {
  try {
    return !!localStorage.getItem(SEEN_KEY);
  } catch {
    return false;
  }
};
const SEEN_KEY = 'pf-desktop-seen';
const MOBILE_Q = '(max-width: 899.98px)';

const ALL_APPS: AppKey[] = [...SYSTEM_APPS, ...projects.map((p) => projectKey(p.id))];

function useMobile() {
  const [m, setM] = useState(() => matchMedia(MOBILE_Q).matches);
  useEffect(() => {
    const mq = matchMedia(MOBILE_Q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return m;
}

function Clock({ withDate }: { withDate?: boolean }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(id);
  }, []);
  const time = new Intl.DateTimeFormat('ar-u-nu-latn', { hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
  const date = new Intl.DateTimeFormat('ar-SY-u-nu-latn', { weekday: 'short', day: 'numeric', month: 'short' }).format(now);
  return (
    <time className={styles.clock} dateTime={now.toISOString()}>
      {withDate && `${date}  `}
      <bdi dir="ltr">{time}</bdi>
    </time>
  );
}

function Tile({ app, size = 'md' }: { app: AppKey; size?: 'md' | 'sm' }) {
  const m = appMeta(app)!;
  return (
    <span
      className={size === 'sm' ? styles.tileSm : styles.tile}
      style={{ '--c1': m.tile[0], '--c2': m.tile[1] } as CSSProperties}
      aria-hidden="true"
      dir="ltr"
    >
      {m.glyph}
    </span>
  );
}

function useTerminalApi(greet: boolean, chips: boolean): TerminalApi {
  const [lines, setLines] = useState<Line[]>([]);
  const history = useRef<string[]>([]);
  const onGreeted = useCallback(() => {
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* storage may be blocked */
    }
  }, []);
  return { lines, setLines, history, greet, onGreeted, chips };
}

/** Open the contact app when anything links to #contact (the dock badge does). */
function useContactLinks(open: (k: AppKey) => void) {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href="#contact"]');
      if (a) open('contact');
    };
    const onHash = () => location.hash === '#contact' && open('contact');
    document.addEventListener('click', onClick, true);
    window.addEventListener('hashchange', onHash);
    onHash();
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('hashchange', onHash);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/* ───────────────────────── Desktop ───────────────────────── */

interface Win {
  key: AppKey;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  min: boolean;
  max: boolean;
}

const area = () => ({ w: window.innerWidth, h: window.innerHeight - BAR_H });

function Desktop() {
  const calm = useStore((s) => s.reducedMotion || s.reduceEffects);
  const firstVisit = useRef(!readSeen()).current;
  const zRef = useRef(10);
  const term = useTerminalApi(firstVisit, false);
  const [selected, setSelected] = useState<AppKey | null>(null);

  const make = useCallback((key: AppKey, count: number): Win => {
    const meta = appMeta(key)!;
    const a = area();
    const w = Math.min(meta.size[0], a.w - 32);
    const h = Math.min(meta.size[1], a.h - safeBottom() - 16);
    const off = (count % 7) * 30;
    return {
      key,
      w,
      h,
      x: Math.max(8, Math.min(a.w - w - 8, Math.round((a.w - w) / 2) + 90 - off * 1.4)),
      y: Math.max(8, Math.min(a.h - safeBottom() - h, 28 + off)),
      z: ++zRef.current,
      min: false,
      max: false,
    };
  }, []);

  const [wins, setWins] = useState<Win[]>(() => (firstVisit ? [make('terminal', 0)] : []));

  const open = useCallback(
    (key: AppKey) => {
      if (!appMeta(key)) return;
      setWins((ws) => {
        const ex = ws.find((w) => w.key === key);
        if (ex) return ws.map((w) => (w.key === key ? { ...w, min: false, z: ++zRef.current } : w));
        return [...ws, make(key, ws.length)];
      });
    },
    [make],
  );
  useContactLinks(open);

  const patch = (key: AppKey, p: Partial<Win>) => setWins((ws) => ws.map((w) => (w.key === key ? { ...w, ...p } : w)));
  const focus = (key: AppKey) => setWins((ws) => (ws.find((w) => w.key === key)?.z === zRef.current ? ws : ws.map((w) => (w.key === key ? { ...w, z: ++zRef.current } : w))));
  const close = (key: AppKey) => setWins((ws) => ws.filter((w) => w.key !== key));

  const visible = wins.filter((w) => !w.min);
  const top = visible.reduce<Win | null>((a, w) => (!a || w.z > a.z ? w : a), null);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || !top || shouldIgnoreGlobalEvent(e)) return;
      if ((e.target as Element | null)?.closest?.('input, textarea')) return;
      close(top.key);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // keep windows inside the viewport when it shrinks
  useEffect(() => {
    const on = () => {
      const a = area();
      setWins((ws) =>
        ws.map((w) => ({ ...w, w: Math.min(w.w, a.w - 8), x: Math.max(0, Math.min(w.x, a.w - Math.min(w.w, a.w - 8))), y: Math.max(0, Math.min(w.y, a.h - safeBottom() - 40)) })),
      );
    };
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

  const onIconKey = (e: KeyboardEvent, key: AppKey) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      open(key);
    }
  };

  return (
    <div className={styles.root} data-calm={calm} dir="rtl" onPointerDown={(e) => e.target === e.currentTarget && setSelected(null)}>
      <Wallpaper />
      <header className={styles.bar}>
        <div className={styles.brand}>
          <EagleMark className={styles.eagle} />
          <span>{profile.name}</span>
        </div>
        <nav className={styles.tabsBar} aria-label="النوافذ المفتوحة">
          {wins.map((w) => {
            const m = appMeta(w.key)!;
            const active = top?.key === w.key;
            return (
              <button
                key={w.key}
                className={styles.taskTab}
                data-active={active}
                aria-pressed={active}
                onClick={() => (w.min ? open(w.key) : active ? patch(w.key, { min: true }) : focus(w.key))}
              >
                <Tile app={w.key} size="sm" />
                <span>{m.title}</span>
              </button>
            );
          })}
        </nav>
        <div className={styles.barEnd}>
          <Clock withDate />
          <ThemeToggle className={styles.barBtn} />
        </div>
      </header>

      <main className={styles.desk} onPointerDown={(e) => e.target === e.currentTarget && setSelected(null)}>
        <ul className={styles.icons} aria-label="سطح المكتب" onPointerDown={(e) => e.target === e.currentTarget && setSelected(null)}>
          {ALL_APPS.map((key) => {
            const m = appMeta(key)!;
            return (
              <li key={key}>
                <button
                  className={styles.icon}
                  data-selected={selected === key}
                  onClick={() => (matchMedia('(pointer: coarse)').matches ? open(key) : setSelected(key))}
                  onDoubleClick={() => open(key)}
                  onKeyDown={(e) => onIconKey(e, key)}
                  aria-label={`فتح ${m.title}`}
                >
                  <Tile app={key} />
                  <span className={styles.iconLabel}>{m.title}</span>
                </button>
              </li>
            );
          })}
        </ul>

        {wins.map((w) => (
          <Window key={w.key} win={w} focused={top?.key === w.key} patch={(p) => patch(w.key, p)} onFocus={() => focus(w.key)} onClose={() => close(w.key)}>
            <AppContent app={w.key} term={term} onOpen={open} />
          </Window>
        ))}
      </main>
    </div>
  );
}

function Wallpaper() {
  return (
    <div className={styles.wallpaper} aria-hidden="true">
      <Lattice className={styles.wallLattice} cell={96} />
      <svg className={styles.wallStar} viewBox="-100 -100 200 200">
        <g fill="none" stroke="currentColor" strokeWidth="1">
          {[0, 15, 30, 45, 60, 75].map((r) => (
            <rect key={r} x="-52" y="-52" width="104" height="104" transform={`rotate(${r})`} opacity={r % 30 ? 0.5 : 1} />
          ))}
          <circle r="96" />
          <circle r="62" />
        </g>
      </svg>
    </div>
  );
}

function Window({ win, focused, patch, onFocus, onClose, children }: { win: Win; focused: boolean; patch: (p: Partial<Win>) => void; onFocus: () => void; onClose: () => void; children: React.ReactNode }) {
  const m = appMeta(win.key)!;
  const ref = useRef<HTMLElement>(null);
  const drag = useRef<{ px: number; py: number; x: number; y: number; safe: number } | null>(null);
  const titleId = `win-${win.key.replace(/\W/g, '_')}`;

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);

  const down = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || win.max || (e.target as Element).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { px: e.clientX, py: e.clientY, x: win.x, y: win.y, safe: safeBottom() };
  };
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const a = area();
    patch({
      x: Math.max(0, Math.min(a.w - win.w, d.x + e.clientX - d.px)),
      y: Math.max(0, Math.min(a.h - d.safe - 40, d.y + e.clientY - d.py)),
    });
  };
  const up = () => {
    drag.current = null;
  };

  return (
    <section
      ref={ref}
      role="dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      className={styles.win}
      data-focused={focused}
      data-max={win.max}
      hidden={win.min}
      style={{ left: win.x, top: win.y, width: win.w, height: win.h, zIndex: win.z }}
      onPointerDown={onFocus}
      onFocus={onFocus}
    >
      <div className={styles.title} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDoubleClick={() => patch({ max: !win.max })}>
        <Tile app={win.key} size="sm" />
        <h2 id={titleId} className={styles.titleText}>
          {m.title}
        </h2>
        <div className={styles.ctl}>
          <button aria-label="تصغير" title="تصغير" onClick={() => patch({ min: true })}>
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2 9h8" />
            </svg>
          </button>
          <button aria-label={win.max ? 'استعادة' : 'تكبير'} title={win.max ? 'استعادة' : 'تكبير'} onClick={() => patch({ max: !win.max })}>
            <svg viewBox="0 0 12 12" aria-hidden="true">
              {win.max ? <path d="M3.5 4.5h5v5h-5zM4.5 4.5v-2h5v5h-1" /> : <rect x="2.5" y="2.5" width="7" height="7" />}
            </svg>
          </button>
          <button className={styles.ctlClose} aria-label="إغلاق" title="إغلاق (Esc)" onClick={onClose}>
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" />
            </svg>
          </button>
        </div>
      </div>
      <div className={styles.winBody}>{children}</div>
    </section>
  );
}

/* ───────────────────────── Phone ───────────────────────── */

function Phone() {
  const calm = useStore((s) => s.reducedMotion || s.reduceEffects);
  const term = useTerminalApi(false, true);
  const [app, setApp] = useState<AppKey | null>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const open = useCallback((k: AppKey) => appMeta(k) && setApp(k), []);
  useContactLinks(open);

  useEffect(() => {
    if (app) sheetRef.current?.focus({ preventScroll: true });
  }, [app]);
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || !app || shouldIgnoreGlobalEvent(e)) return;
      if ((e.target as Element | null)?.closest?.('input, textarea')) return;
      setApp(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [app]);

  const meta = app ? appMeta(app) : null;
  return (
    <div className={styles.root} data-calm={calm} dir="rtl" data-phone="">
      <Wallpaper />
      <header className={styles.status}>
        <Clock />
        <span className={styles.statusName}>
          <EagleMark className={styles.eagle} /> {profile.name}
        </span>
        <ThemeToggle className={styles.barBtn} />
      </header>
      <main className={styles.home}>
        <ul className={styles.appGrid} aria-label="التطبيقات">
          {ALL_APPS.map((key) => {
            const m = appMeta(key)!;
            return (
              <li key={key}>
                <button className={styles.icon} onClick={() => setApp(key)} aria-label={`فتح ${m.title}`}>
                  <Tile app={key} />
                  <span className={styles.iconLabel}>{m.title}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </main>
      {app && meta && (
        <section ref={sheetRef} className={styles.sheet} role="dialog" aria-labelledby="sheet-title" tabIndex={-1}>
          <div className={styles.sheetBar}>
            <button className={styles.back} onClick={() => setApp(null)} aria-label="رجوع إلى الشاشة الرئيسية">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 5l7 7-7 7" />
              </svg>
            </button>
            <h2 id="sheet-title">{meta.title}</h2>
          </div>
          <div className={styles.sheetBody}>
            <AppContent app={app} term={term} onOpen={open} />
          </div>
        </section>
      )}
    </div>
  );
}

export default function ModeView() {
  const mobile = useMobile();
  return mobile ? <Phone /> : <Desktop />;
}
