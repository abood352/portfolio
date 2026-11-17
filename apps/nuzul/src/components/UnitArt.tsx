import { useId, type CSSProperties } from 'react';
import type { Category } from '../api/types';

/**
 * Procedural illustrations of each place — exterior per category plus pool, majlis and bedroom
 * views — tinted with the unit's palette. No photos to download, every unit looks different,
 * and the sky follows the theme (sunset by day, night sky in dark mode).
 */
export type ArtView = 'exterior' | 'pool' | 'majlis' | 'bedroom';

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function Sky({ id, sun = true, seed }: { id: string; sun?: boolean; seed: number }) {
  const sx = 70 + (seed % 260);
  return (
    <>
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--sky-1)" />
          <stop offset="1" stopColor="var(--sky-2)" />
        </linearGradient>
      </defs>
      <rect width="400" height="260" fill={`url(#${id}s)`} />
      {sun && <circle cx={sx} cy={58} r={26} fill="#fff4d6" opacity="0.9" />}
    </>
  );
}

function Dunes({ y = 190 }: { y?: number }) {
  return (
    <>
      <path d={`M0 ${y - 14}C80 ${y - 40} 150 ${y - 8} 220 ${y - 22}S350 ${y - 46} 400 ${y - 24}V260H0z`} fill="var(--dune-2)" />
      <path d={`M0 ${y}C70 ${y - 18} 160 ${y + 8} 250 ${y - 6}S360 ${y - 14} 400 ${y - 4}V260H0z`} fill="var(--dune-1)" />
    </>
  );
}

function Palm({ x, y, s = 1, flip = false }: { x: number; y: number; s?: number; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <path d="M0 0C2-20 1-40 6-62" stroke="#8a5a32" strokeWidth="5" fill="none" strokeLinecap="round" />
      <g fill="#3f8f5a">
        <path d="M6-62C-10-70-26-64-34-52-20-60-8-60 6-62z" />
        <path d="M6-62C20-74 38-70 46-58 30-64 18-63 6-62z" />
        <path d="M6-62C0-80 10-92 22-94 12-84 8-74 6-62z" />
        <path d="M6-62C-6-78-22-80-30-76-16-74-6-70 6-62z" />
        <path d="M6-62C18-60 30-48 32-36 22-48 14-56 6-62z" />
      </g>
    </g>
  );
}

function Pool({ x, y, w, h, id }: { x: number; y: number; w: number; h: number; id: string }) {
  return (
    <g>
      <defs>
        <linearGradient id={`${id}p`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7fe0d6" />
          <stop offset="1" stopColor="var(--pool)" />
        </linearGradient>
      </defs>
      <rect x={x - 6} y={y - 5} width={w + 12} height={h + 10} rx={h / 2 + 4} fill="#f4ede2" />
      <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={`url(#${id}p)`} />
      <g stroke="#ffffff" strokeOpacity="0.7" strokeWidth="2" fill="none" strokeLinecap="round" className="ripple">
        <path d={`M${x + w * 0.2} ${y + h * 0.45}q8 -4 16 0t16 0`} />
        <path d={`M${x + w * 0.55} ${y + h * 0.65}q8 -4 16 0t16 0`} />
      </g>
    </g>
  );
}

function Exterior({ category, a, b, id, seed }: { category: Category; a: string; b: string; id: string; seed: number }) {
  const night = seed % 5 === 0;
  if (category === 'camp')
    return (
      <>
        <Sky id={id} seed={seed} sun={!night} />
        {night && [20, 70, 130, 210, 260, 330, 370].map((x, i) => <circle key={x} cx={x} cy={20 + ((i * 37) % 70)} r={1.6} fill="#fff" />)}
        {/* rocks */}
        <path d="M250 190c0-50 14-90 40-96 20-4 30 20 40 40 8 16 30 22 34 56z" fill="#b8734a" opacity="0.85" />
        <path d="M40 190c4-40 20-60 36-58s20 30 30 58z" fill="#c4825a" opacity="0.8" />
        <Dunes />
        {[
          [110, 196, 1.15],
          [200, 188, 0.9],
        ].map(([x, y, s], i) => (
          <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
            <path d="M-46 0 0-48 46 0z" fill={i ? b : '#2b2420'} />
            <path d="M-46 0 0-48 46 0" fill="none" stroke="#f3e2c6" strokeWidth="3" />
            <path d="M-10 0 0-18 10 0z" fill="#ffcf73" />
            <path d="M-40 -6h80" stroke={a} strokeWidth="4" strokeDasharray="6 5" />
          </g>
        ))}
        <g transform="translate(300 214)">
          <ellipse rx="26" ry="7" fill="#6b4a33" />
          <path d="M-10 -2c2-14 8-10 10-24 4 12 10 10 10 24z" fill="#ff8a3d" className="flame" />
          <path d="M-4 -2c1-8 4-6 4-14 3 7 6 6 6 14z" fill="#ffd36b" className="flame" />
        </g>
      </>
    );
  if (category === 'apartment') {
    const sea = seed % 2 === 0;
    return (
      <>
        <Sky id={id} seed={seed} />
        {sea ? (
          <rect y="168" width="400" height="92" fill="#4aa9c9" opacity="0.75" />
        ) : (
          <>
            <path d="M0 170 70 90l50 50 60-80 80 90 60-50 80 70v110H0z" fill="#7d9b7a" />
            <path d="M0 150c60-14 120 6 200-6s150 10 200-2" stroke="#fff" strokeOpacity="0.7" strokeWidth="18" fill="none" strokeLinecap="round" />
          </>
        )}
        <rect x="120" y="58" width="160" height="202" rx="6" fill="#f6efe4" />
        {Array.from({ length: 4 }, (_, r) =>
          Array.from({ length: 3 }, (_, c) => (
            <g key={`${r}${c}`}>
              <rect x={138 + c * 46} y={74 + r * 44} width="34" height="28" rx="3" fill={r === 2 && c === 1 ? '#ffcf73' : '#9fc7d9'} />
              <path d={`M${134 + c * 46} ${104 + r * 44}h42`} stroke={a} strokeWidth="4" />
            </g>
          )),
        )}
        <rect x="186" y="230" width="28" height="30" rx="3" fill={b} />
        <Palm x={92} y={260} s={0.9} />
        <Palm x={312} y={260} s={0.8} flip />
      </>
    );
  }
  if (category === 'farm')
    return (
      <>
        <Sky id={id} seed={seed} />
        <rect y="176" width="400" height="84" fill="#a9c47f" />
        {[30, 80, 330, 380].map((x, i) => (
          <Palm key={x} x={x} y={200 + (i % 2) * 8} s={0.9 + (i % 2) * 0.15} flip={i > 1} />
        ))}
        <path d="M120 186V120l16-16h128l16 16v66z" fill="#d8b48a" />
        <path d="M120 120h160" stroke="#b98d60" strokeWidth="6" />
        {[140, 170, 200, 230, 260].map((x) => (
          <path key={x} d={`M${x} 104v-10h12v10`} fill="#d8b48a" />
        ))}
        <path d="M188 186v-34a12 12 0 0 1 24 0v34z" fill={b} />
        <rect x="142" y="140" width="22" height="24" rx="2" fill={a} />
        <rect x="236" y="140" width="22" height="24" rx="2" fill={a} />
        <Pool x={150} y={214} w={130} h={26} id={id} />
      </>
    );
  if (category === 'resthouse')
    return (
      <>
        <Sky id={id} seed={seed} />
        <rect y="150" width="400" height="110" fill="#e9d9bf" />
        <rect x="20" y="114" width="360" height="56" fill="#efe2cc" />
        <path d="M20 114h360" stroke={a} strokeWidth="5" />
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d={`M${34 + i * 30} 114l6-10 6 10`} fill="#efe2cc" />
        ))}
        <path d="M180 170v-40a20 20 0 0 1 40 0v40z" fill={b} />
        {/* bait al-sha'ar (black tent) majlis and the football pitch inside */}
        <path d="M50 236l30-36h80l30 36z" fill="#2b2420" />
        <path d="M60 236v-20M180 236v-20" stroke="#2b2420" strokeWidth="3" />
        <path d="M70 230h100" stroke="#c0392b" strokeWidth="6" strokeDasharray="10 6" />
        <rect x="236" y="196" width="140" height="54" rx="4" fill="#5fae5f" />
        <path d="M306 196v54M236 223h140" stroke="#fff" strokeWidth="2" opacity="0.8" />
        <circle cx="306" cy="223" r="9" fill="none" stroke="#fff" strokeWidth="2" opacity="0.8" />
        <Palm x={30} y={170} s={0.8} />
        <Palm x={372} y={170} s={0.85} flip />
      </>
    );
  // chalet
  return (
    <>
      <Sky id={id} seed={seed} />
      <rect y="170" width="400" height="90" fill="#efe4d3" />
      <rect x="70" y="86" width="190" height="100" rx="4" fill="#fbf7f0" />
      <rect x="250" y="116" width="90" height="70" rx="4" fill="#f1e8db" />
      <path d="M60 86h210" stroke={a} strokeWidth="8" strokeLinecap="round" />
      <rect x="92" y="108" width="62" height="56" rx="4" fill="#9fc7d9" />
      <path d="M123 108v56" stroke="#fbf7f0" strokeWidth="3" />
      <rect x="172" y="120" width="40" height="66" rx="4" fill={b} />
      <rect x="270" y="134" width="50" height="30" rx="3" fill="#9fc7d9" />
      <Pool x={90} y={204} w={220} h={34} id={id} />
      <g transform="translate(340 210)">
        <path d="M0 0v-46" stroke="#6b4a33" strokeWidth="3" />
        <path d="M-30-44a30 14 0 0 1 60 0z" fill={b} />
      </g>
      <Palm x={42} y={196} s={0.95} />
    </>
  );
}

function Interior({ view, a, b, id }: { view: Exclude<ArtView, 'exterior'>; a: string; b: string; id: string }) {
  if (view === 'pool')
    return (
      <>
        <Sky id={id} seed={120} />
        <rect y="120" width="400" height="140" fill="#efe4d3" />
        <Pool x={40} y={150} w={320} h={70} id={id} />
        {[70, 150].map((x) => (
          <g key={x} transform={`translate(${x} 248)`}>
            <path d="M0 0l60-14" stroke={b} strokeWidth="9" strokeLinecap="round" />
            <path d="M6 2v8M54-10v10" stroke="#6b4a33" strokeWidth="3" />
          </g>
        ))}
        <g transform="translate(320 132)">
          <path d="M0 0v-60" stroke="#6b4a33" strokeWidth="3" />
          <path d="M-34-58a34 16 0 0 1 68 0z" fill={a} />
        </g>
        <Palm x={20} y={140} s={0.8} />
      </>
    );
  if (view === 'majlis')
    return (
      <>
        <rect width="400" height="260" fill="#f3e9da" />
        <rect y="0" width="400" height="150" fill="#efe1cb" />
        {/* Sadu-pattern floor cushions along three walls */}
        <rect x="20" y="150" width="360" height="40" rx="6" fill={b} />
        <path d="M20 170h360" stroke="#fff" strokeOpacity="0.5" strokeWidth="2" strokeDasharray="10 8" />
        {Array.from({ length: 9 }, (_, i) => (
          <g key={i} transform={`translate(${40 + i * 40} 130)`}>
            <rect x="-16" y="0" width="32" height="26" rx="6" fill={i % 2 ? a : '#c0392b'} />
            <path d="M-10 13l10-8 10 8-10 8z" fill="#fff" opacity="0.6" />
          </g>
        ))}
        <rect x="60" y="206" width="280" height="40" rx="4" fill="#c0392b" opacity="0.85" />
        <path d="M60 226h280" stroke="#f3e2c6" strokeWidth="3" strokeDasharray="4 6" />
        <g transform="translate(200 212)">
          {/* dallah */}
          <path d="M-10 0c-2-14 2-22 10-24 8 2 12 10 10 24z" fill="#d4a02c" />
          <path d="M10-12c8-4 14-12 18-20" stroke="#d4a02c" strokeWidth="3" fill="none" />
          <circle cx="0" cy="-28" r="4" fill="#d4a02c" />
          <rect x="22" y="-8" width="8" height="10" rx="2" fill="#fff" />
          <rect x="34" y="-8" width="8" height="10" rx="2" fill="#fff" />
        </g>
        <rect x="150" y="30" width="100" height="70" rx="50" fill="#9fc7d9" opacity="0.8" />
      </>
    );
  return (
    <>
      <rect width="400" height="260" fill="#f4ece0" />
      <rect x="250" y="40" width="110" height="90" rx="6" fill="#9fc7d9" />
      <path d="M305 40v90M250 85h110" stroke="#f4ece0" strokeWidth="4" />
      <rect x="40" y="110" width="80" height="60" rx="10" fill={a} />
      <rect x="40" y="150" width="260" height="70" rx="10" fill="#fbf7f0" />
      <rect x="40" y="186" width="260" height="34" rx="6" fill={b} />
      <rect x="60" y="134" width="60" height="26" rx="10" fill="#ffffff" />
      <rect x="130" y="134" width="60" height="26" rx="10" fill="#ffffff" />
      <rect x="318" y="160" width="40" height="60" rx="4" fill="#d8b48a" />
      <circle cx="338" cy="148" r="12" fill="#ffcf73" />
      <path d="M338 160v-6" stroke="#6b4a33" strokeWidth="3" />
    </>
  );
}

export function UnitArt({ category, palette, seed, view = 'exterior', className, style }: { category: Category; palette: [string, string]; seed: string; view?: ArtView; className?: string; style?: CSSProperties }) {
  const id = useId().replace(/:/g, '');
  const h = hash(seed);
  return (
    <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" className={className} style={style} aria-hidden="true" focusable="false">
      {view === 'exterior' ? <Exterior category={category} a={palette[0]} b={palette[1]} id={id} seed={h} /> : <Interior view={view} a={palette[0]} b={palette[1]} id={id} />}
    </svg>
  );
}

export const CATEGORY_ICON: Record<Category, 'pool' | 'tent' | 'palm' | 'building' | 'home'> = {
  chalet: 'pool',
  resthouse: 'home',
  camp: 'tent',
  farm: 'palm',
  apartment: 'building',
};
