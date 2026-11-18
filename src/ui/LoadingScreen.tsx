import { useEffect, useRef, useState } from 'react';
import { profile } from '../data/profile';
import { setSimpleMode, useStore } from '../store/useStore';
import styles from './ui.module.css';
import { EagleMark } from './EagleMark';

const stages = ['رسم الهيكل السلكي', 'ضبط الشبكة والمسافات', 'اختيار الخطوط', 'تلوين الواجهة', 'جاهز للعرض'];
// wireframe boxes of a small UI mock: header, hero, two cards
const frameBoxes = [
  { x: 6, y: 6, w: 108, h: 12 },
  { x: 6, y: 24, w: 108, h: 30 },
  { x: 6, y: 60, w: 52, h: 24 },
  { x: 62, y: 60, w: 52, h: 24 },
];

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
  const stageIndex = Math.min(stages.length - 1, Math.floor(peak.current * stages.length));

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
    <div className={`${styles.loading} ${entered ? styles.loadingOut : ''}`}>
      <p className="sr-only" role="status" aria-live="polite">
        {stages[stageIndex]}
      </p>
      <EagleMark className={styles.loadingStar} style={{ color: 'var(--accent)' }} />
      <p className={styles.loadingName}>{profile.name}</p>
      <p className={styles.loadingRole}>{profile.role}</p>
      <div className={styles.loadingProcess}>
        <svg viewBox="0 0 120 90" className={styles.loadingFrame} aria-hidden="true">
          {frameBoxes.map((b, i) => {
            const t = Math.min(1, Math.max(0, peak.current * frameBoxes.length - i));
            return (
              <g key={i} style={{ opacity: 0.25 + 0.75 * Math.min(1, peak.current * 6 - i * 0.5) }}>
                <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="3" className={styles.loadingWire} />
                <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="3" className={styles.loadingFill} style={{ opacity: t }} />
              </g>
            );
          })}
        </svg>
        <ol className={styles.loadingStages}>
          {stages.map((label, i) => {
            const shown = peak.current >= i / stages.length;
            const complete = i === stages.length - 1 ? percent >= 100 : peak.current >= (i + 1) / stages.length;
            return (
              <li key={label} aria-hidden={!shown || undefined} className={`${styles.loadingStage} ${shown ? styles.loadingStageOn : ''}`}>
                <span className={`${styles.loadingCheck} ${complete ? styles.loadingCheckDone : ''}`} aria-hidden="true">
                  {complete ? '✓' : ''}
                </span>
                {label}
              </li>
            );
          })}
        </ol>
      </div>
      <div className={styles.loadingBar} aria-hidden="true">
        <span style={{ transform: `scaleX(${peak.current})` }} />
      </div>
      <p className={styles.loadingPercent}>
        <span dir="ltr" aria-hidden="true">
          {percent}%
        </span>
      </p>
      <button type="button" className={styles.loadingLite} onClick={() => setSimpleMode(true)}>
        التصفح المبسط بدلاً من ذلك
      </button>
    </div>
  );
}
