import { useEffect, useRef, useState } from 'react';
import { profile } from '../data/profile';
import { useStore } from '../store/useStore';
import styles from './ui.module.css';
import { EagleMark } from './EagleMark';

/** شاشة تحميل تعكس تقدّماً فعلياً: الخطوط، حزمة المشهد، صور المشاريع، وتجميع المظلِّلات. */
export function LoadingScreen() {
  const total = useStore((s) => s.loadTotal);
  const done = useStore((s) => s.loadDone);
  const sceneReady = useStore((s) => s.sceneReady);
  const entered = useStore((s) => s.entered);
  const [gone, setGone] = useState(false);
  const peak = useRef(0);

  // تجميع المشهد يُسجَّل آخراً، فنحجز له حصة حتى لا يبلغ العدّاد 100% قبله
  const raw = sceneReady ? 1 : total ? Math.min(done / (total + 1), 0.96) : 0;
  peak.current = Math.max(peak.current, raw);
  const percent = Math.round(peak.current * 100);

  useEffect(() => {
    if (!sceneReady) return;
    const enter = setTimeout(() => useStore.getState().set({ entered: true }), 350);
    const remove = setTimeout(() => setGone(true), 1400);
    return () => {
      clearTimeout(enter);
      clearTimeout(remove);
    };
  }, [sceneReady]);

  if (gone) return null;

  return (
    <div className={`${styles.loading} ${entered ? styles.loadingOut : ''}`} role="status" aria-live="polite">
      <EagleMark className={styles.loadingStar} style={{ color: 'var(--accent)' }} />
      <p className={styles.loadingName}>{profile.name}</p>
      <p className={styles.loadingRole}>{profile.role}</p>
      <div className={styles.loadingBar} aria-hidden="true">
        <span style={{ transform: `scaleX(${peak.current})` }} />
      </div>
      <p className={styles.loadingPercent}>
        <span dir="ltr">{percent}%</span>
        <span className="sr-only"> جارٍ تجهيز المعرض</span>
      </p>
    </div>
  );
}
