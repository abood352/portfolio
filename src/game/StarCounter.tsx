import { useEffect, useRef, useState } from 'react';
import { useGame, TOTAL_STARS } from './state';
import { StarIcon } from './StarIcon';
import styles from './game.module.css';

export function StarCounter({ className }: { className?: string }) {
  const count = useGame((s) => s.found.length);
  const openPanel = useGame((s) => s.openPanel);
  const [pulse, setPulse] = useState(false);
  const prev = useRef(count);

  useEffect(() => {
    if (count > prev.current) {
      setPulse(true);
      prev.current = count;
      const t = setTimeout(() => setPulse(false), 700);
      return () => clearTimeout(t);
    }
    prev.current = count;
  }, [count]);

  return (
    <button
      type="button"
      className={`${styles.counter} ${pulse ? styles.pulse : ''} ${className ?? ''}`}
      aria-label={`صيد النجوم: وجدت ${count} من ${TOTAL_STARS}`}
      aria-haspopup="dialog"
      onClick={openPanel}
    >
      <StarIcon className={styles.counterIcon} filled={count > 0} />
      <span dir="ltr">
        {count}/{TOTAL_STARS}
      </span>
    </button>
  );
}
