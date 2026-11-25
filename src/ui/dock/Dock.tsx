import { useEffect, useRef } from 'react';
import { scenes } from '../../config/camera';
import { profile } from '../../data/profile';
import { StarCounter } from '../../game';
import { modes } from '../../modes/registry';
import { scrollApi, setReduceEffects, useStore } from '../../store/useStore';
import styles from './dock.module.css';
import { ModeSwitcher } from './ModeSwitcher';
import type { ViewMode } from '../../modes/ids';

const MODES_LABEL = 'طرق العرض';
const CONTACT_SHORT_LABEL = 'تواصل';

/** Floating toolbar present in every view mode. */
export function Dock({ mode }: { mode: ViewMode }) {
  const entered = useStore((s) => s.entered);
  const activeProject = useStore((s) => s.activeProject);
  const activeDemo = useStore((s) => s.activeDemo);
  const cleanView = useStore((s) => s.cleanView);
  const reduceEffects = useStore((s) => s.reduceEffects);
  const open = useStore((s) => s.modeSwitcherOpen);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const is3D = mode === '3d';
  // lets other layers (e.g. the game toast) position themselves relative to the dock
  useEffect(() => {
    document.documentElement.dataset.dock = mode;
    return () => {
      delete document.documentElement.dataset.dock;
    };
  }, [mode]);
  const dockHidden = useStore((s) => s.dockHidden);
  const hidden = dockHidden || (is3D && (!entered || cleanView)) || activeProject !== null || activeDemo !== null;

  const modeLabel = modes.find((m) => m.id === mode)?.label;
  const modesTip = modeLabel ? `${MODES_LABEL} — الحالية: ${modeLabel}` : MODES_LABEL;
  const effectsTip = `تقليل المؤثرات: ${reduceEffects ? 'مفعّل' : 'متوقف'}`;

  // full label from 761px up, short one below; the 3D dock shows the dot only (tooltip + aria-label carry the text)
  const badgeContent = (
    <>
      <span className={styles.dot} aria-hidden="true" />
      <span className={`${styles.label} ${styles.labelFull}`}>{profile.available}</span>
      <span className={`${styles.label} ${styles.labelShort}`}>{CONTACT_SHORT_LABEL}</span>
    </>
  );

  return (
    <>
      {!hidden && (
        <div className={`${styles.dock} ${is3D ? styles.dock3d : ''}`} role="toolbar" aria-label="أدوات الموقع">
          {is3D ? (
            <button
              type="button"
              className={`${styles.item} ${styles.badge}`}
              aria-label={`تواصل — ${profile.available}`}
              data-tip={profile.available}
              onClick={() => scrollApi.goToScene(Math.max(0, scenes.findIndex((s) => s.id === 'contact')))}
            >
              {badgeContent}
            </button>
          ) : (
            <a className={`${styles.item} ${styles.badge}`} href="#contact" aria-label={`تواصل — ${profile.available}`} data-tip={profile.available}>
              {badgeContent}
            </a>
          )}
          <button
            ref={triggerRef}
            type="button"
            className={styles.item}
            aria-label={modesTip}
            data-tip={modesTip}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => useStore.setState({ modeSwitcherOpen: true })}
          >
            <svg viewBox="0 0 24 24" className={styles.icon} aria-hidden="true">
              <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
              <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
              <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
              <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
            </svg>
            <span className={styles.label}>
              {MODES_LABEL}
              {modeLabel && <span className={styles.labelFull}> · {modeLabel}</span>}
            </span>
          </button>
          <button
            type="button"
            className={`${styles.item} ${styles.iconOnly}`}
            aria-label="تقليل المؤثرات"
            data-tip={effectsTip}
            aria-pressed={reduceEffects}
            onClick={() => setReduceEffects(!reduceEffects)}
          >
            <svg viewBox="0 0 24 24" className={styles.icon} aria-hidden="true">
              <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
              {reduceEffects && <path d="M4 20L20 4" />}
            </svg>
          </button>
          <span className={styles.tipWrap} data-tip="لعبة صيد النجوم">
            <StarCounter className={styles.stars} />
          </span>
        </div>
      )}
      {open && <ModeSwitcher returnFocusTo={triggerRef} />}
    </>
  );
}
