import { useGame } from './state';
import { StarIcon } from './StarIcon';
import styles from './game.module.css';

/** نجمة مخفية صغيرة: تُوضع ضمن النص ولا تغيّر التخطيط. */
export function HiddenStar({ id }: { id: string }) {
  const found = useGame((s) => s.found.includes(id));
  const find = useGame((s) => s.find);
  return (
    <button
      type="button"
      className={`${styles.hidden} ${found ? styles.hiddenFound : ''}`}
      aria-label={found ? 'نجمة وجدتها' : 'نجمة مخفية'}
      aria-disabled={found || undefined}
      tabIndex={found ? -1 : 0}
      onClick={(e) => {
        e.stopPropagation();
        if (!found) find(id);
      }}
    >
      <StarIcon className={styles.icon} filled={found} />
      {found && <span className={styles.burst} aria-hidden="true" />}
    </button>
  );
}
