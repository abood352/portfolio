import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { contactLinks } from '../data/profile';
import { Memory, MEMORY_PAIRS } from './Memory';
import { STARS, TOTAL_STARS, useGame } from './state';
import { StarIcon } from './StarIcon';
import { useDialog } from './useDialog';
import styles from './game.module.css';

const PASSPHRASE = 'ياسمين الشام';
const SUBJECT = 'وجدت النجوم الثمانية — ياسمين الشام';

function Toast() {
  const toast = useGame((s) => s.toast);
  const [shownKey, setShownKey] = useState<number | null>(null);
  useEffect(() => {
    if (!toast) {
      setShownKey(null);
      return;
    }
    setShownKey(toast.key);
    const t = setTimeout(() => setShownKey(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);
  return (
    <div className={styles.toastRegion} aria-live="polite" role="status">
      {toast && shownKey === toast.key && (
        <p className={styles.toast} key={toast.key}>
          <StarIcon className={styles.toastIcon} />
          <span>
            وجدت نجمة — <bdi>{toast.count}</bdi> من <bdi>{TOTAL_STARS}</bdi>
          </span>
        </p>
      )}
    </div>
  );
}

function Panel() {
  const found = useGame((s) => s.found);
  const celebrated = useGame((s) => s.celebrated);
  const close = useGame((s) => s.closePanel);
  const reset = useGame((s) => s.reset);
  const openCelebration = useGame((s) => s.openCelebration);
  const [tab, setTab] = useState<'stars' | 'memory'>('stars');
  const [confirm, setConfirm] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, close);
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const order = ['stars', 'memory'] as const;
    let next: (typeof order)[number] | null = null;
    // RTL: ArrowRight moves to the previous tab, ArrowLeft to the next
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') next = order[(order.indexOf(tab) + 1) % order.length];
    else if (e.key === 'Home') next = order[0];
    else if (e.key === 'End') next = order[order.length - 1];
    if (!next) return;
    e.preventDefault();
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };
  const complete = found.length === TOTAL_STARS;

  return (
    <div className={styles.layer}>
      <div className={styles.backdrop} onClick={close} />
      <div ref={ref} className={styles.panel} role="dialog" aria-modal="true" aria-labelledby="game-title" data-lenis-prevent>
        <div className={styles.head}>
          <h2 id="game-title">صيد النجوم الدمشقية</h2>
          <button type="button" className={styles.ghost} onClick={close} aria-label="إغلاق" title="إغلاق">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className={styles.tabs} role="tablist" aria-label="أقسام اللعبة" onKeyDown={onTabKey}>
          <button type="button" role="tab" id="tab-stars" aria-selected={tab === 'stars'} tabIndex={tab === 'stars' ? 0 : -1} aria-controls="pane-stars" className={tab === 'stars' ? styles.tabOn : ''} onClick={() => setTab('stars')}>
            النجوم
          </button>
          <button type="button" role="tab" id="tab-memory" aria-selected={tab === 'memory'} tabIndex={tab === 'memory' ? 0 : -1} aria-controls="pane-memory" className={tab === 'memory' ? styles.tabOn : ''} onClick={() => setTab('memory')}>
            لعبة الذاكرة
          </button>
        </div>
        <div className={styles.body}>
          {tab === 'stars' ? (
            <div role="tabpanel" id="pane-stars" aria-labelledby="tab-stars">
              <p className={styles.intro}>ثمانية نجوم دمشقية اختبأت في أرجاء الموقع: في الجولة ثلاثية الأبعاد، وفي الموقع المبسط، وفي نافذة مشروع وفي دراسة حالة. اتبع التلميحات واجمعها كلها.</p>
              <div className={styles.progress} role="progressbar" aria-valuemin={0} aria-valuemax={TOTAL_STARS} aria-valuenow={found.length} aria-label="التقدم">
                <i style={{ '--p': `${(found.length / TOTAL_STARS) * 100}%` } as CSSProperties} />
              </div>
              <p className={styles.progressText}>
                <bdi dir="ltr">
                  {found.length} / {TOTAL_STARS}
                </bdi>
              </p>
              <ol className={styles.hints}>
                {STARS.map((s) => {
                  const ok = found.includes(s.id);
                  return (
                    <li key={s.id} className={ok ? styles.hintFound : ''}>
                      <span className={styles.hintMark} aria-hidden="true">
                        {ok ? '✓' : <StarIcon filled={false} />}
                      </span>
                      <span>
                        {ok && <span className={styles.srOnly}>وُجدت: </span>}
                        {s.hint}
                      </span>
                    </li>
                  );
                })}
              </ol>
              {complete && celebrated && (
                <button type="button" className={styles.primary} onClick={openCelebration}>
                  عرض الاحتفال وكلمة السر
                </button>
              )}
              <div className={styles.reset}>
                {confirm ? (
                  <>
                    <span>سيُمسح تقدمك. متأكد؟</span>
                    <button
                      type="button"
                      className={styles.danger}
                      onClick={() => {
                        reset();
                        setConfirm(false);
                      }}
                    >
                      نعم، امسح
                    </button>
                    <button type="button" className={styles.ghost} onClick={() => setConfirm(false)}>
                      تراجع
                    </button>
                  </>
                ) : (
                  <button type="button" className={styles.ghost} onClick={() => setConfirm(true)}>
                    ابدأ من جديد
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div role="tabpanel" id="pane-memory" aria-labelledby="tab-memory">
              <p className={styles.intro}>اقلب بطاقتين وطابق أسماء <bdi>{MEMORY_PAIRS}</bdi> مشاريع بأقل وقت وحركات.</p>
              <Memory />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Celebration() {
  const close = useGame((s) => s.closeCelebration);
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, close);
  const email = contactLinks.find((l) => l.id === 'email');
  const href = email ? `${email.href}?subject=${encodeURIComponent(SUBJECT)}` : undefined;
  return (
    <div className={`${styles.layer} ${styles.layerTop}`}>
      <div className={styles.backdrop} onClick={close} />
      <div className={styles.confetti} aria-hidden="true">
        {Array.from({ length: 22 }, (_, i) => (
          <StarIcon key={i} className={styles.piece} />
        ))}
      </div>
      <div ref={ref} className={`${styles.panel} ${styles.celebrate}`} role="dialog" aria-modal="true" aria-labelledby="celebrate-title" data-lenis-prevent>
        <StarIcon className={styles.bigStar} />
        <h2 id="celebrate-title">أنت مستكشف دمشقي حقيقي!</h2>
        <p>جمعت النجوم الثمانية كلها، وهذا يعني أنك تنظر إلى التفاصيل بالعين التي أصمم بها. شكراً لوقتك وفضولك، ويسعدني أن نصنع شيئاً جميلاً معاً.</p>
        <p className={styles.secret}>
          كلمة السر: <strong>{PASSPHRASE}</strong>
        </p>
        <div className={styles.actions}>
          {href && (
            <a className={styles.primary} href={href}>
              تواصل معي واذكر كلمة السر
            </a>
          )}
          <button type="button" className={styles.ghost} onClick={close}>
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}

export function GameHost() {
  const panelOpen = useGame((s) => s.panelOpen);
  const celebrationOpen = useGame((s) => s.celebrationOpen);
  return (
    <>
      {panelOpen && <Panel />}
      {celebrationOpen && <Celebration />}
      <Toast />
    </>
  );
}
