import { useEffect, useRef, type RefObject } from 'react';
import { useDialog } from '../../game/useDialog';
import { isModeAvailable, modes } from '../../modes/registry';
import { setMode, useStore, type ViewMode } from '../../store/useStore';
import styles from './dock.module.css';

function detectWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}
const webglDetected = detectWebGL();

const particlePoints = [
  [30, 40], [42, 24], [60, 14], [78, 24], [90, 40], [60, 34], [48, 48], [72, 48], [60, 58], [24, 52], [96, 52],
];

function Preview({ id }: { id: ViewMode }) {
  const props = { viewBox: '0 0 120 70', className: styles.preview, 'aria-hidden': true } as const;
  switch (id) {
    case '3d':
      return (
        <svg {...props}>
          <path d="M10 60L60 40L110 60M10 60V30L60 10L110 30V60M60 40V10" />
          <path d="M35 50V36L60 26L85 36V50" opacity=".5" />
        </svg>
      );
    case 'simple':
      return (
        <svg {...props}>
          <rect x="20" y="8" width="80" height="54" rx="4" />
          <path d="M30 20h40M30 30h60M30 38h60M30 46h36" />
        </svg>
      );
    case 'desktop':
      return (
        <svg {...props}>
          <rect x="8" y="8" width="104" height="54" rx="4" opacity=".4" />
          <rect x="18" y="16" width="48" height="32" rx="3" />
          <rect x="52" y="26" width="48" height="30" rx="3" className={styles.fill} />
        </svg>
      );
    case 'cinematic':
      return (
        <svg {...props}>
          <rect x="8" y="14" width="104" height="42" rx="3" />
          <path d="M52 27l16 8-16 8z" className={styles.fill} />
          <path d="M8 8h104M8 62h104" opacity=".5" />
        </svg>
      );
    case 'particles':
      return (
        <svg {...props} className={`${styles.preview} ${styles.dots}`}>
          {particlePoints.map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="3" />
          ))}
        </svg>
      );
    default:
      return (
        <svg {...props}>
          <rect x="10" y="10" width="46" height="24" rx="3" />
          <rect x="62" y="10" width="48" height="24" rx="3" />
          <rect x="10" y="40" width="30" height="20" rx="3" />
          <rect x="46" y="40" width="64" height="20" rx="3" />
        </svg>
      );
  }
}

const close = () => useStore.setState({ modeSwitcherOpen: false });

export function ModeSwitcher({ returnFocusTo }: { returnFocusTo: RefObject<HTMLElement | null> }) {
  const current = useStore((s) => s.mode);
  const reduced = useStore((s) => s.reducedMotion || s.reduceEffects);
  const webglOk = useStore((s) => !s.webglFailed) && webglDetected;
  const dialogRef = useRef<HTMLDivElement>(null);

  useDialog(dialogRef, close, returnFocusTo);
  // must stay after useDialog: its effect focuses the first control, this one then moves focus to the current mode
  useEffect(() => {
    dialogRef.current?.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
  }, []);

  return (
    <div className={styles.backdrop} onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div
        ref={dialogRef}
        className={`${styles.dialog} ${reduced ? styles.still : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="mode-switcher-title"
        aria-describedby="mode-switcher-hint"
        data-lenis-prevent
      >
        <header className={styles.dialogHead}>
          <div>
            <h2 id="mode-switcher-title">طرق العرض</h2>
            <p id="mode-switcher-hint" className={styles.dialogHint}>
              المحتوى نفسه بست طرق عرض. اختر ما يناسبك، ويمكنك التبديل في أي وقت.
            </p>
          </div>
          <button type="button" className={styles.close} aria-label="إغلاق" title="إغلاق" onClick={close}>
            <svg viewBox="0 0 24 24" className={styles.icon} aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>
        <ul className={styles.grid}>
          {modes.map((m) => {
            const available = isModeAvailable(m.id, webglOk);
            const note = !m.ready ? 'قريباً' : m.needsWebGL && !webglOk ? 'غير مدعوم على جهازك' : null;
            return (
              <li key={m.id}>
                <button
                  type="button"
                  className={styles.card}
                  aria-disabled={!available || undefined}
                  aria-describedby={note ? `mode-note-${m.id}` : undefined}
                  aria-current={current === m.id ? 'true' : undefined}
                  onClick={() => {
                    if (!available) return;
                    if (m.id === current) close();
                    else setMode(m.id);
                  }}
                >
                  <Preview id={m.id} />
                  <strong>{m.label}</strong>
                  <span className={styles.tagline}>{m.tagline}</span>
                  {note && (
                    <span id={`mode-note-${m.id}`} className={styles.chip}>
                      {note}
                    </span>
                  )}
                  {current === m.id && <span className={`${styles.chip} ${styles.chipOn}`}>الحالي</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
