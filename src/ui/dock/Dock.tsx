import { useEffect, useRef } from 'react';
import { scenes } from '../../config/camera';
import { profile } from '../../data/profile';
import { StarCounter } from '../../game';
import { scrollApi, setReduceEffects, useStore } from '../../store/useStore';
import styles from './dock.module.css';
import { ModeSwitcher } from './ModeSwitcher';
import type { ViewMode } from '../../modes/ids';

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

  return (
    <>
      {!hidden && (
        <div className={`${styles.dock} ${is3D ? styles.dock3d : ''}`} role="toolbar" aria-label="أدوات الموقع">
          {is3D ? (
            <button
              type="button"
              className={`${styles.item} ${styles.badge}`}
              aria-label={profile.available}
              title={profile.available}
              onClick={() => scrollApi.goToScene(Math.max(0, scenes.findIndex((s) => s.id === 'contact')))}
            >
              <span className={styles.dot} aria-hidden="true" />
              <span className={styles.label}>{profile.available}</span>
            </button>
          ) : (
            <a className={`${styles.item} ${styles.badge}`} href="#contact" aria-label={profile.available} title={profile.available}>
              <span className={styles.dot} aria-hidden="true" />
              <span className={styles.label}>{profile.available}</span>
            </a>
          )}
          <button
            ref={triggerRef}
            type="button"
            className={styles.item}
            aria-label="طرق العرض"
            title="طرق العرض"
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
            <span className={styles.label}>طرق العرض</span>
          </button>
          <button
            type="button"
            className={`${styles.item} ${styles.iconOnly}`}
            aria-label="تقليل المؤثرات"
            title="تقليل المؤثرات"
            aria-pressed={reduceEffects}
            onClick={() => setReduceEffects(!reduceEffects)}
          >
            <svg viewBox="0 0 24 24" className={styles.icon} aria-hidden="true">
              <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
              {reduceEffects && <path d="M4 20L20 4" />}
            </svg>
          </button>
          <StarCounter className={styles.stars} />
        </div>
      )}
      {open && <ModeSwitcher returnFocusTo={triggerRef} />}
    </>
  );
}
