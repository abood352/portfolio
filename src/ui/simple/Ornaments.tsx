import { useId, type CSSProperties } from 'react';
import styles from './simple.module.css';

/**
 * زخارف الوضع المبسط — كلها SVG مرسومة بالكود وتتلوّن بمتغيرات الثيم (currentColor).
 * النجمة الثمانية والمشربية والقوس عناصر من الهندسة الدمشقية التقليدية بصياغة معاصرة.
 */

const square = (size: number) => ({ x: -size, y: -size, width: size * 2, height: size * 2 });

/** وردة هندسية: طبقات من النجمة الثمانية تُرسم خطاً خطاً ثم تدور ببطء شديد. */
export function Rosette({ className }: { className?: string }) {
  const layers = [
    { size: 190, turns: [0, 45], width: 1.1 },
    { size: 150, turns: [22.5, 67.5], width: 0.9 },
    { size: 112, turns: [0, 45], width: 1.6 },
    { size: 70, turns: [22.5, 67.5], width: 1 },
    { size: 36, turns: [0, 45], width: 1.8 },
  ];
  return (
    <svg className={`${styles.rosette} ${className ?? ''}`} viewBox="-280 -280 560 560" aria-hidden="true">
      <g className={styles.rosetteSpin}>
        <circle r="272" className={styles.rosetteDots} />
        <circle r="236" strokeWidth="0.7" pathLength={1} />
        {layers.slice(0, 2).map((layer, i) =>
          layer.turns.map((turn) => (
            <rect key={`${i}-${turn}`} {...square(layer.size)} transform={`rotate(${turn})`} strokeWidth={layer.width} pathLength={1} style={{ '--d': `${i * 160}ms` } as CSSProperties} />
          )),
        )}
      </g>
      <g className={styles.rosetteSpinReverse}>
        {layers.slice(2).map((layer, i) =>
          layer.turns.map((turn) => (
            <rect key={`${i}-${turn}`} {...square(layer.size)} transform={`rotate(${turn})`} strokeWidth={layer.width} pathLength={1} style={{ '--d': `${320 + i * 160}ms` } as CSSProperties} />
          )),
        )}
        {Array.from({ length: 8 }, (_, i) => (
          <line key={i} x1="0" y1="-112" x2="0" y2="-236" transform={`rotate(${i * 45})`} strokeWidth="0.7" pathLength={1} style={{ '--d': '700ms' } as CSSProperties} />
        ))}
      </g>
      <rect {...square(13)} transform="rotate(45)" className={styles.rosetteCore} />
    </svg>
  );
}

/** خلفية مشربية مكرّرة تتلاشى عند الأطراف. */
export function Lattice({ className, cell = 84 }: { className?: string; cell?: number }) {
  const id = useId();
  const c = cell;
  const h = c / 2;
  const r = c * 0.34;
  const d = r * Math.SQRT1_2;
  return (
    <svg className={`${styles.lattice} ${className ?? ''}`} aria-hidden="true">
      <defs>
        <pattern id={id} width={c} height={c} patternUnits="userSpaceOnUse">
          <g fill="none" stroke="currentColor" strokeWidth="1">
            <rect x={h - d} y={h - d} width={d * 2} height={d * 2} />
            <rect x={h - d} y={h - d} width={d * 2} height={d * 2} transform={`rotate(45 ${h} ${h})`} />
            <path d={`M${h} 0V${h - r}M${h} ${c}V${h + r}M0 ${h}H${h - r}M${c} ${h}H${h + r}`} />
            <path d={`M0 0L${h - d} ${h - d}M${c} 0L${h + d} ${h - d}M0 ${c}L${h - d} ${h + d}M${c} ${c}L${h + d} ${h + d}`} />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

/** نجمة ثمانية صغيرة تُستخدم كفاصل وعلامة. */
export function Star({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="-12 -12 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect {...square(7)} />
      <rect {...square(7)} transform="rotate(45)" />
    </svg>
  );
}

export function Arrow({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 17 7 7M7 16V7h9" />
    </svg>
  );
}

export function Cube({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
      <path d="m12 2.8 8 4.6v9.2l-8 4.6-8-4.6V7.4l8-4.6ZM4 7.4l8 4.6 8-4.6M12 12v9.2" />
    </svg>
  );
}
