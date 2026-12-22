import { profile } from '../../data/profile';
import { StarCounter } from '../../game';
import { setReduceEffects, useStore } from '../../store/useStore';
import styles from './dock.module.css';

const CONTACT_SHORT_LABEL = 'تواصل';

/** Floating toolbar: contact, reduce effects and the star hunt. */
export function Dock() {
  const hidden = useStore((s) => s.activeProject !== null || s.activeDemo !== null);
  const reduceEffects = useStore((s) => s.reduceEffects);
  const effectsTip = `تقليل المؤثرات: ${reduceEffects ? 'مفعّل' : 'متوقف'}`;

  if (hidden) return null;

  return (
    <div className={styles.dock} role="toolbar" aria-label="أدوات الموقع">
      {/* full label from 761px up, short one below */}
      <a className={`${styles.item} ${styles.badge}`} href="#contact" aria-label={`تواصل — ${profile.available}`} data-tip={profile.available}>
        <span className={styles.dot} aria-hidden="true" />
        <span className={`${styles.label} ${styles.labelFull}`}>{profile.available}</span>
        <span className={`${styles.label} ${styles.labelShort}`}>{CONTACT_SHORT_LABEL}</span>
      </a>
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
  );
}
