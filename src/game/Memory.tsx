import { useEffect, useMemo, useRef, useState } from 'react';
import { projects } from '../data/projects';
import { useGame } from './state';
import styles from './game.module.css';

interface Card {
  uid: number;
  pair: string;
  name: string;
  colors: [string, string];
}

const picks = projects.filter((p) => !p.draft).slice(0, 6);
/** Number of pairs actually dealt (used by the intro copy). */
export const MEMORY_PAIRS = picks.length;

function deal(): Card[] {
  const cards = picks.flatMap((p, i) => [0, 1].map((k) => ({ uid: i * 2 + k, pair: p.id, name: p.name, colors: p.colors })));
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function Memory() {
  const best = useGame((s) => s.memoryBest);
  const submit = useGame((s) => s.submitMemoryTime);
  const [cards, setCards] = useState<Card[]>(deal);
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [done, setDone] = useState<number | null>(null);
  const startedAt = useRef<number | null>(null);
  const lock = useRef(false);
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    if (done !== null) return;
    const t = setInterval(() => {
      if (startedAt.current !== null) setElapsed(Math.round((Date.now() - startedAt.current) / 1000));
    }, 500);
    return () => clearInterval(t);
  }, [done]);

  const index = useMemo(() => new Map(cards.map((c, i) => [c.uid, i + 1])), [cards]);

  const flip = (card: Card) => {
    if (lock.current || done !== null || open.includes(card.uid) || matched.includes(card.pair)) return;
    if (startedAt.current === null) startedAt.current = Date.now();
    const next = [...open, card.uid];
    setOpen(next);
    if (next.length < 2) return;
    setMoves((m) => m + 1);
    const [a, b] = next.map((uid) => cards.find((c) => c.uid === uid)!);
    if (a.pair === b.pair) {
      const all = [...matched, a.pair];
      setMatched(all);
      setOpen([]);
      if (all.length === cards.length / 2) {
        const secs = Math.max(1, Math.round((Date.now() - (startedAt.current ?? Date.now())) / 1000));
        setElapsed(secs);
        setDone(secs);
        submit(secs);
      }
    } else {
      lock.current = true;
      timers.current.push(
        window.setTimeout(() => {
          setOpen([]);
          lock.current = false;
        }, 850),
      );
    }
  };

  const restart = () => {
    timers.current.forEach(clearTimeout);
    lock.current = false;
    startedAt.current = null;
    setCards(deal());
    setOpen([]);
    setMatched([]);
    setMoves(0);
    setElapsed(0);
    setDone(null);
  };

  return (
    <div className={styles.memory}>
      <p className={styles.memoryStats}>
        <span>
          الحركات <b dir="ltr">{moves}</b>
        </span>
        <span>
          الوقت <b dir="ltr">{fmt(elapsed)}</b>
        </span>
        <span>
          أفضل وقت <b dir="ltr">{best === null ? '—' : fmt(best)}</b>
        </span>
      </p>
      <div className={styles.grid}>
        {cards.map((c) => {
          const isMatched = matched.includes(c.pair);
          const shown = isMatched || open.includes(c.uid);
          return (
            <button
              key={c.uid}
              type="button"
              className={`${styles.card} ${shown ? styles.cardOpen : ''} ${isMatched ? styles.cardMatched : ''}`}
              aria-label={isMatched ? `«${c.name}، متطابقة»` : shown ? c.name : `بطاقة مقلوبة ${index.get(c.uid)}`}
              aria-disabled={isMatched || undefined}
              onClick={() => flip(c)}
            >
              <span className={styles.cardInner}>
                <span className={styles.cardBack} aria-hidden="true">
                  ✦
                </span>
                <span className={styles.cardFront} aria-hidden="true">
                  <i style={{ background: `linear-gradient(135deg, ${c.colors[0]}, ${c.colors[1]})` }} />
                  <span>{c.name}</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <div role="status" className={styles.memoryResult}>
        {done !== null && (
          <p>
            أحسنت! أنهيتها في <b dir="ltr">{fmt(done)}</b> بـ <b dir="ltr">{moves}</b> حركة. أفضل وقت: <b dir="ltr">{fmt(best ?? done)}</b>
          </p>
        )}
      </div>
      <button type="button" className={styles.ghost} onClick={restart}>
        {done !== null ? 'العب مرة أخرى' : 'اخلط البطاقات'}
      </button>
    </div>
  );
}
