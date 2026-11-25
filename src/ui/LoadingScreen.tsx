import { useEffect, useId, useRef, useState } from 'react';
import { profile } from '../data/profile';
import { setSimpleMode, useStore } from '../store/useStore';
import styles from './loading.module.css';
import { EagleMark } from './EagleMark';

/** How long the load may run before we reassure (1) and then promote the simple-mode exit (2). */
const HINT_AFTER_MS = 5000;
const SLOW_AFTER_MS = 12000;
/** Must cover the 450ms fade in loading.module.css before the overlay is unmounted. */
const REMOVE_AFTER_MS = 600;

const hints = ['', 'قد يستغرق التجهيز بضع ثوانٍ على بعض الأجهزة.', 'التحميل أبطأ من المعتاد. يمكنك المتابعة فوراً بالتصفح المبسط.'] as const;

/** Loading screen driven by real progress: fonts, the scene bundle, project images and shader compilation. */
export function LoadingScreen() {
  const total = useStore((s) => s.loadTotal);
  const done = useStore((s) => s.loadDone);
  const fontsReady = useStore((s) => s.fontsReady);
  const sceneReady = useStore((s) => s.sceneReady);
  const entered = useStore((s) => s.entered);
  const [gone, setGone] = useState(false);
  const [slow, setSlow] = useState<0 | 1 | 2>(0);
  const peak = useRef(0);
  const statusId = useId();

  // Tasks register as the scene mounts, so a share stays reserved until the scene reports ready;
  // `peak` keeps the percentage from ever moving backwards when the total grows.
  const raw = sceneReady ? 1 : total ? Math.min(done / (total + 1), 0.96) : 0;
  peak.current = Math.max(peak.current, raw);
  const percent = Math.round(peak.current * 100);

  const status = !fontsReady ? 'تحميل الخطوط…' : !sceneReady ? 'تجهيز الجولة ثلاثية الأبعاد…' : 'جاهز';

  // Enter as soon as the scene is ready; unmount once the fade has finished.
  useEffect(() => {
    if (!sceneReady) return;
    useStore.getState().set({ entered: true });
    const remove = setTimeout(() => setGone(true), REMOVE_AFTER_MS);
    return () => clearTimeout(remove);
  }, [sceneReady]);

  // Escalate the simple-mode exit while the load is still running.
  useEffect(() => {
    if (sceneReady) return;
    const hint = setTimeout(() => setSlow(1), HINT_AFTER_MS);
    const slower = setTimeout(() => setSlow(2), SLOW_AFTER_MS);
    return () => {
      clearTimeout(hint);
      clearTimeout(slower);
    };
  }, [sceneReady]);

  if (gone) return null;

  return (
    <div className={`${styles.root} ${entered ? styles.out : ''}`} inert={entered}>
      <div className={styles.content}>
        <p id={statusId} className="sr-only" role="status" aria-live="polite">
          {status}
        </p>
        <EagleMark className={styles.eagle} />
        <p className={styles.name}>{profile.name}</p>
        <p className={styles.role}>{profile.role}</p>
        <div className={styles.progress}>
          <div className={styles.bar} role="progressbar" aria-labelledby={statusId} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
            <span className={`${styles.fill} ${sceneReady ? '' : styles.busy}`} style={{ inlineSize: `${percent}%` }} />
          </div>
          <div className={styles.meta} aria-hidden="true">
            <span className={styles.status}>{status}</span>
            <span className={styles.percent} dir="ltr">
              {percent}%
            </span>
          </div>
        </div>
        <p className={styles.hint} aria-live="polite">
          {slow > 0 && (
            <span key={slow} className={styles.hintText}>
              {hints[slow]}
            </span>
          )}
        </p>
        <button type="button" className={`${styles.pill} ${slow === 2 ? styles.pillPrimary : ''}`} onClick={() => setSimpleMode(true)}>
          انتقل إلى التصفح المبسط
        </button>
      </div>
    </div>
  );
}
