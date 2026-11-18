import { useI18n } from '@pf/core/react/i18n';
import { useId, type ReactNode } from 'react';
import type { Category, L } from '../api/types';
import s from './poster.module.css';

/**
 * Procedural event art: no photos, one small SVG generator per category, tinted by the event's palette
 * (`palette[0]` the dark base, `palette[1]` the accent). The title is real text in Reem Kufi over the art.
 * The artwork is decorative (aria-hidden); the title is repeated by the card or page around it.
 */
export interface PosterEvent {
  id: string;
  category: Category;
  palette: [string, string];
  title: L;
}

const hash = (str: string) => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
};
/** a small deterministic 0..1 source so each event's poster differs a little */
const rnd = (seed: number, i: number) => {
  const x = Math.sin(seed * 0.001 + i * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

interface ArtProps {
  c0: string;
  c1: string;
  seed: number;
  u: string;
}

const Base = ({ c0, c1, u, glow = 0.5 }: ArtProps & { glow?: number }) => (
  <>
    <defs>
      <radialGradient id={`${u}g`} cx="50%" cy="34%" r="80%">
        <stop offset="0" stopColor={c1} stopOpacity={glow} />
        <stop offset="1" stopColor={c1} stopOpacity="0" />
      </radialGradient>
    </defs>
    <rect width="300" height="400" fill={c0} />
    <rect width="300" height="400" fill={`url(#${u}g)`} />
  </>
);

function Concert(p: ArtProps) {
  const { c1, u, seed } = p;
  const beams = [0, 1, 2, 3, 4].map((i) => {
    const x = 30 + i * 60;
    const lean = (rnd(seed, i) - 0.5) * 150 + (i - 2) * 24;
    return `M${x - 5} -10L${x + lean - 34} 330L${x + lean + 34} 330L${x + 5} -10Z`;
  });
  return (
    <>
      <Base {...p} glow={0.35} />
      <defs>
        <linearGradient id={`${u}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c1} stopOpacity="0.8" />
          <stop offset="1" stopColor={c1} stopOpacity="0" />
        </linearGradient>
      </defs>
      {beams.map((d, i) => (
        <path key={i} d={d} fill={`url(#${u}b)`} opacity={0.38 + (i % 2) * 0.2} />
      ))}
      <rect x="10" y="6" width="280" height="5" rx="2.5" fill="#fff" opacity="0.4" />
      {[0, 1, 2, 3, 4].map((i) => (
        <circle key={i} cx={30 + i * 60} cy="14" r="6" fill="#fff" opacity="0.85" />
      ))}
      <ellipse cx="150" cy="312" rx="130" ry="20" fill={c1} opacity="0.35" />
      <ellipse cx="150" cy="312" rx="80" ry="10" fill={c1} opacity="0.4" />
      {Array.from({ length: 15 }, (_, i) => (
        <circle key={i} cx={i * 22 - 6 + rnd(seed, i + 9) * 10} cy={394 - rnd(seed, i + 3) * 14} r={15 + rnd(seed, i + 5) * 5} fill="#000" opacity="0.5" />
      ))}
    </>
  );
}

function Football(p: ArtProps) {
  const { c1 } = p;
  const line = { stroke: c1, strokeWidth: 2.5, fill: 'none', opacity: 0.6 } as const;
  return (
    <>
      <Base {...p} glow={0.25} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect key={i} x="0" y={i * 67} width="300" height="33.5" fill="#fff" opacity="0.05" />
      ))}
      <g {...line}>
        <rect x="30" y="70" width="240" height="250" />
        <path d="M30 195h240" />
        <circle cx="150" cy="195" r="36" />
        <rect x="90" y="70" width="120" height="46" />
        <rect x="90" y="274" width="120" height="46" />
        <rect x="120" y="70" width="60" height="18" />
        <rect x="120" y="302" width="60" height="18" />
        <path d="M122 116a30 30 0 0 0 56 0M122 274a30 30 0 0 1 56 0" />
      </g>
      <circle cx="150" cy="195" r="30" fill={c1} opacity="0.3" />
      <circle cx="150" cy="195" r="13" fill="#fff" />
      <path d="M150 187.5l6.2 4.6-2.4 7.3h-7.6l-2.4-7.3z" fill="#1a1022" />
      <path d="M150 182v5.5M163 191l-6.800 1.200M158 207l-4.200-6.400M142 207l4.200-6.400M137 191l6.800 1.200" stroke="#1a1022" strokeWidth="1.4" fill="none" />
    </>
  );
}

function Comedy(p: ArtProps) {
  const { c1, u } = p;
  return (
    <>
      <Base {...p} glow={0.2} />
      <defs>
        <linearGradient id={`${u}c`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.75" />
          <stop offset="1" stopColor={c1} stopOpacity="0.1" />
        </linearGradient>
      </defs>
      <path d="M142 -10L30 332H270L158 -10Z" fill={`url(#${u}c)`} opacity="0.55" />
      <ellipse cx="150" cy="332" rx="122" ry="22" fill={c1} opacity="0.5" />
      <ellipse cx="150" cy="332" rx="84" ry="13" fill="#fff" opacity="0.28" />
      <path d="M150 246v80" stroke="#e8e8ee" strokeWidth="4" strokeLinecap="round" />
      <ellipse cx="150" cy="328" rx="26" ry="6" fill="#111" opacity="0.6" />
      <rect x="138" y="196" width="24" height="46" rx="12" fill="#e8e8ee" />
      <path d="M138 212h24M138 220h24M138 228h24" stroke="#555" strokeWidth="1.6" opacity="0.7" />
      <path d="M130 226a20 20 0 0 0 40 0" stroke="#e8e8ee" strokeWidth="3.4" fill="none" strokeLinecap="round" />
      <path d="M150 246v-4" stroke="#e8e8ee" strokeWidth="3.4" />
    </>
  );
}

function Theatre(p: ArtProps) {
  const { c1, u } = p;
  const drape = 'M0 0H118C96 110 112 250 74 400H0Z';
  return (
    <>
      <Base {...p} glow={0.45} />
      <defs>
        <linearGradient id={`${u}d`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={c1} stopOpacity="0.95" />
          <stop offset="1" stopColor={c1} stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <ellipse cx="150" cy="300" rx="90" ry="14" fill="#fff" opacity="0.2" />
      <path d="M150 20L96 340H204Z" fill="#fff" opacity="0.1" />
      <rect x="0" y="336" width="300" height="64" fill="#000" opacity="0.45" />
      {[0, 1].map((side) => (
        <g key={side} transform={side ? 'translate(300 0) scale(-1 1)' : undefined}>
          <path d={drape} fill={`url(#${u}d)`} />
          <path d="M22 0C16 140 30 260 12 400M46 0C34 140 52 260 30 400M72 0C58 140 78 260 52 400" stroke="#000" strokeWidth="5" opacity="0.18" fill="none" />
        </g>
      ))}
      <path d={`M0 0H300V34${Array.from({ length: 6 }, () => 'a25 24 0 0 1 -50 0').join(' ')}Z`} fill={c1} />
      <path d="M0 34h300" stroke="#000" opacity="0.2" strokeWidth="3" />
      <path d="M150 150l6 13 14 2-10 10 3 14-13-7-13 7 3-14-10-10 14-2z" fill="#fff" opacity="0.85" />
    </>
  );
}

function Esports(p: ArtProps) {
  const { c1, u } = p;
  return (
    <>
      <Base {...p} glow={0.3} />
      <defs>
        <pattern id={`${u}h`} width="34.6" height="60" patternUnits="userSpaceOnUse" patternTransform="rotate(0)">
          <path d="M17.3 0L34.6 10V30L17.3 40L0 30V10ZM17.3 40V60M0 30L-0 50M34.6 30V50" stroke={c1} strokeWidth="1.4" fill="none" opacity="0.4" />
        </pattern>
      </defs>
      <rect width="300" height="400" fill={`url(#${u}h)`} />
      <path d="M-20 300L200 -10H260L40 410H-20Z" fill={c1} opacity="0.16" />
      <path d="M40 410L260 -10H280L60 410Z" fill={c1} opacity="0.7" />
      <circle cx="150" cy="190" r="74" stroke={c1} strokeWidth="6" fill="none" opacity="0.8" />
      <circle cx="150" cy="190" r="56" stroke="#fff" strokeWidth="2" fill="none" opacity="0.55" strokeDasharray="6 8" />
      <path d="M116 190l34-34 34 34-34 34z" fill={c1} opacity="0.85" />
      <path d="M130 292l12 12-12 12M150 292l12 12-12 12M170 292l12 12-12 12" stroke={c1} strokeWidth="4" fill="none" strokeLinecap="round" />
    </>
  );
}

function Festival(p: ArtProps) {
  const { c0, c1, seed } = p;
  const strings = [
    { y: 36, q: 92 },
    { y: 78, q: 70 },
    { y: 120, q: 58 },
  ];
  const pt = (y: number, q: number, t: number) => ({ x: -10 + 320 * t, y: y + 2 * (1 - t) * t * q });
  const lantern = (x: number, y: number, k: number) => (
    <g key={k} transform={`translate(${x} ${y})`}>
      <path d="M0 -60V0" stroke="#fff" strokeWidth="1.5" opacity="0.5" />
      <circle r="34" fill={c1} opacity="0.22" cy="26" />
      <rect x="-9" y="0" width="18" height="6" rx="2" fill="#2b1a0e" />
      <path d="M-14 8h28c6 16 4 32-2 44h-24C-18 40-20 24-14 8Z" fill={c1} />
      <path d="M-14 8h28M-12 30h24" stroke="#fff" opacity="0.35" strokeWidth="1.4" />
      <rect x="-9" y="52" width="18" height="5" rx="2" fill="#2b1a0e" />
      <path d="M0 57v14" stroke={c1} strokeWidth="2" />
    </g>
  );
  return (
    <>
      <Base {...p} glow={0.5} />
      <path d="M232 70a30 30 0 1 0 22 52a24 24 0 1 1-22-52z" fill="#fff" opacity="0.88" transform="translate(-4 -36) scale(0.7)" />
      {strings.map((st, si) => (
        <g key={si}>
          <path d={`M-10 ${st.y}Q150 ${st.y + st.q * 2} 310 ${st.y}`} stroke="#000" strokeWidth="1.4" opacity="0.5" fill="none" />
          {Array.from({ length: 9 }, (_, i) => {
            const t = (i + 0.5) / 9;
            const q = pt(st.y, st.q, t);
            return (
              <g key={i}>
                <circle cx={q.x} cy={q.y + 5} r="9" fill={c1} opacity="0.22" />
                <circle cx={q.x} cy={q.y + 5} r="3.8" fill={i % 3 === 0 ? '#fff' : c1} />
              </g>
            );
          })}
        </g>
      ))}
      {lantern(62, 190, 1)}
      {lantern(238, 214, 2)}
      {lantern(150, 160, 3)}
      <path d={`M0 400V${326 - rnd(seed, 2) * 14}Q80 ${268 + rnd(seed, 3) * 20} 150 ${312}T300 ${296}V400Z`} fill={c0} opacity="0.9" />
      <path d="M0 400V350Q90 316 170 346T300 330V400Z" fill="#000" opacity="0.35" />
    </>
  );
}

function Heritage(p: ArtProps) {
  const { c0, c1, u } = p;
  return (
    <>
      <Base {...p} glow={0.4} />
      <defs>
        <pattern id={`${u}m`} width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M20 2L38 20L20 38L2 20Z" stroke={c1} strokeWidth="1.6" fill="none" opacity="0.45" />
          <circle cx="20" cy="20" r="4" fill={c1} opacity="0.35" />
        </pattern>
      </defs>
      <rect width="300" height="400" fill={`url(#${u}m)`} />
      <path d="M50 400V196a100 100 0 0 1 200 0V400Z" fill={c0} stroke={c1} strokeWidth="5" />
      <path d="M74 400V200a76 76 0 0 1 152 0V400Z" fill="#000" opacity="0.3" stroke={c1} strokeWidth="2.5" />
      <path d="M96 400V206a54 54 0 0 1 108 0V400Z" fill={c1} opacity="0.22" />
      <path d="M150 62a24 24 0 1 0 14 43a19 19 0 1 1-14-43z" fill="#fff" opacity="0.9" />
      <path d="M176 78l3 7 7 .6-5.400 4.600 1.700 7-6.300-3.800-6.300 3.800 1.700-7-5.400-4.600 7-.6z" fill="#fff" opacity="0.9" transform="translate(6 -6) scale(0.9)" />
      <path d="M0 360h300" stroke={c1} strokeWidth="3" opacity="0.5" />
    </>
  );
}

function Family(p: ArtProps) {
  const { c0, c1, seed } = p;
  const cols = ['#ff6b8a', '#ffd166', '#5fd4cb', '#9fb0f0', '#fff'];
  return (
    <>
      <Base {...p} glow={0.5} />
      <path d="M0 0H300" stroke="#fff" strokeWidth="1.5" opacity="0.5" />
      {Array.from({ length: 10 }, (_, i) => (
        <path key={i} d={`M${i * 30 + 4} 0L${i * 30 + 19} 26L${i * 30 + 34} 0Z`} fill={cols[i % 5]} opacity="0.9" />
      ))}
      {[0, 1, 2, 3, 4].map((i) => {
        const x = 40 + i * 54 + (rnd(seed, i) - 0.5) * 16;
        const y = 120 + rnd(seed, i + 6) * 90;
        const r = 30 + rnd(seed, i + 2) * 10;
        return (
          <g key={i}>
            <path d={`M${x} ${y + r}Q${x - 8} ${y + r + 60} ${x + 4} 340`} stroke="#fff" opacity="0.6" strokeWidth="1.6" fill="none" />
            <ellipse cx={x} cy={y} rx={r * 0.82} ry={r} fill={cols[i]} />
            <ellipse cx={x - r * 0.28} cy={y - r * 0.3} rx={r * 0.18} ry={r * 0.3} fill="#fff" opacity="0.45" />
            <path d={`M${x - 4} ${y + r}h8l-4 7z`} fill={cols[i]} />
          </g>
        );
      })}
      {Array.from({ length: 14 }, (_, i) => (
        <path key={i} d="M0 -6l2 4.500 5 .6-3.600 3.300 1 5-4.400-2.500-4.400 2.500 1-5L-7-.9l5-.6z" transform={`translate(${rnd(seed, i + 20) * 290 + 5} ${60 + rnd(seed, i + 40) * 280}) scale(${0.8 + rnd(seed, i + 7)})`} fill={i % 2 ? '#fff' : c1} opacity="0.8" />
      ))}
      <path d="M0 400V340Q70 300 140 332T300 320V400Z" fill={c0} opacity="0.85" />
    </>
  );
}

const ART: Record<Category, (p: ArtProps) => ReactNode> = {
  concert: Concert,
  football: Football,
  comedy: Comedy,
  theatre: Theatre,
  esports: Esports,
  festival: Festival,
  heritage: Heritage,
  family: Family,
};

/** The art alone (decorative); use `Poster` for the framed version with the title. */
export function PosterArt({ event }: { event: PosterEvent }) {
  const u = useId().replace(/:/g, '');
  const Art = ART[event.category] ?? Concert;
  return (
    <svg className={s.art} viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <Art c0={event.palette[0]} c1={event.palette[1]} seed={hash(event.id)} u={u} />
    </svg>
  );
}

export function Poster({ event, variant = 'card', showTitle = true, className = '' }: { event: PosterEvent; variant?: 'card' | 'hero' | 'thumb'; showTitle?: boolean; className?: string }) {
  const { l, t } = useI18n();
  return (
    <div className={`${s.poster} ${s[variant]} ${className}`} style={{ ['--p0' as string]: event.palette[0], ['--p1' as string]: event.palette[1] }}>
      <PosterArt event={event} />
      <span className={s.scrim} aria-hidden="true" />
      {showTitle && variant !== 'thumb' && (
        <div className={s.caption} aria-hidden="true">
          <small>{t(`cat.${event.category}`)}</small>
          <b>{l(event.title)}</b>
        </div>
      )}
    </div>
  );
}
