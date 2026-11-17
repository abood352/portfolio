import { useI18n } from '@pf/core/react/i18n';
import { useId, type CSSProperties, type ReactNode } from 'react';
import type { PropertyType } from '../api/types';

/**
 * Architectural illustrations instead of photos: one drawing system (Najdi crenellations,
 * mashrabiya screens, arched doors, palms) parameterised by type, wall/trim colours and a
 * seed, plus interiors and a floor plan generated from the listing's rooms and area.
 * Each view is a few KB of SVG and follows light/dark mode for the sky.
 */
type View = 'facade' | 'living' | 'bedroom';

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0) % 1000) / 1000;
}

function Sky({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--sky-top, #9cc3ea)" />
          <stop offset="1" stopColor="var(--sky-bottom, #f4e6d0)" />
        </linearGradient>
      </defs>
      <rect width="400" height="260" fill={`url(#${id}sky)`} />
      <circle cx="320" cy="58" r="22" fill="#fff6dc" opacity=".85" />
      <path d="M0 214h400v46H0z" fill="#d9c4a0" />
      <path d="M0 214h400" stroke="#c5ad86" strokeWidth="2" />
    </>
  );
}

function Palm({ x, s = 1 }: { x: number; s?: number }) {
  return (
    <g transform={`translate(${x} 214) scale(${s})`}>
      <path d="M0 0c-2-30 2-60 6-86" stroke="#7a5a36" strokeWidth="7" fill="none" strokeLinecap="round" />
      {[-70, -30, 10, 50, 90, 130].map((a) => (
        <path key={a} d="M6-86c18-10 36-6 48 6-16-4-30-2-48-6z" fill="#3f7a46" transform={`rotate(${a} 6 -86)`} />
      ))}
    </g>
  );
}

function Crenels({ x, y, w, color }: { x: number; y: number; w: number; color: string }) {
  const n = Math.floor(w / 16);
  return (
    <g fill={color}>
      {Array.from({ length: n }, (_, i) => (
        <path key={i} d={`M${x + i * 16 + 2} ${y}l6-10 6 10z`} />
      ))}
    </g>
  );
}

function Window({ x, y, w = 26, h = 34, trim, mashrabiya }: { x: number; y: number; w?: number; h?: number; trim: string; mashrabiya?: boolean }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="2" fill="#2d4258" />
      <rect x={x + 3} y={y + 3} width={w - 6} height={h - 6} fill="#8fb4cf" opacity=".55" />
      {mashrabiya && (
        <g stroke={trim} strokeWidth="1.6" opacity=".9">
          {Array.from({ length: 4 }, (_, i) => (
            <path key={i} d={`M${x} ${y + 6 + i * 7}h${w}M${x + 4 + i * 6} ${y}v${h}`} />
          ))}
        </g>
      )}
      <rect x={x - 3} y={y + h} width={w + 6} height="4" fill={trim} />
    </g>
  );
}

function Facade({ type, wall, trim, seed, shade }: { type: PropertyType; wall: string; trim: string; seed: string; shade: string }) {
  const r = hash(seed);
  switch (type) {
    case 'apartment': {
      const floors = 4 + Math.floor(r() * 2);
      const top = 214 - floors * 34 - 10;
      return (
        <>
          <Palm x={70} s={0.8} />
          <rect x="120" y={top} width="170" height={214 - top} fill={wall} />
          <rect x="120" y={top} width="170" height={214 - top} fill={shade} />
          <Crenels x={120} y={top} w={170} color={wall} />
          {Array.from({ length: floors }, (_, f) =>
            Array.from({ length: 4 }, (_, c) => (
              <g key={`${f}-${c}`}>
                <Window x={134 + c * 38} y={top + 12 + f * 34} w={22} h={22} trim={trim} mashrabiya={c % 3 === 0} />
                {c % 2 === 1 && <rect x={130 + c * 38} y={top + 36 + f * 34} width="30" height="4" fill={trim} opacity=".8" />}
              </g>
            )),
          )}
          <path d="M190 214v-26a15 15 0 0 1 30 0v26z" fill="#3a2a1f" />
          <rect x="114" y="208" width="182" height="6" fill={trim} />
          <Palm x={330} s={0.9} />
        </>
      );
    }
    case 'townhouse':
      return (
        <>
          {[0, 1, 2].map((i) => {
            const x = 70 + i * 90;
            const top = 112 + (i % 2) * 10;
            return (
              <g key={i}>
                <rect x={x} y={top} width="86" height={214 - top} fill={wall} />
                <rect x={x} y={top} width="86" height={214 - top} fill={shade} />
                <Crenels x={x} y={top} w={86} color={wall} />
                <Window x={x + 12} y={top + 16} trim={trim} mashrabiya />
                <Window x={x + 48} y={top + 16} trim={trim} />
                <path d={`M${x + 30} 214v-30a13 13 0 0 1 26 0v30z`} fill="#3a2a1f" />
                <rect x={x} y={top + 58} width="86" height="4" fill={trim} />
              </g>
            );
          })}
          <Palm x={40} s={0.75} />
          <Palm x={360} s={0.7} />
        </>
      );
    case 'land':
      return (
        <>
          <path d="M60 236 120 200h200l40 36z" fill="#e5cfa6" stroke="#b39463" strokeWidth="2" strokeDasharray="8 6" />
          {[
            [120, 200],
            [320, 200],
            [360, 236],
            [60, 236],
          ].map(([x, y]) => (
            <g key={`${x}${y}`}>
              <rect x={x - 2} y={y - 14} width="4" height="14" fill="#7a5a36" />
              <rect x={x - 5} y={y - 18} width="10" height="5" fill="#c0392b" />
            </g>
          ))}
          <g transform="translate(205 150)">
            <rect x="-2" y="0" width="4" height="62" fill="#5b4632" />
            <rect x="-44" y="-30" width="88" height="34" rx="4" fill={trim} />
            <rect x="-38" y="-24" width="76" height="6" rx="3" fill="#fff" opacity=".85" />
            <rect x="-38" y="-12" width="48" height="6" rx="3" fill="#fff" opacity=".6" />
          </g>
          <Palm x={40} s={0.8} />
          <Palm x={372} s={0.65} />
        </>
      );
    default: {
      // villa / floor: two storeys behind a boundary wall with a gate
      const wide = type === 'villa';
      const x0 = wide ? 92 : 112;
      const w = wide ? 216 : 176;
      return (
        <>
          <Palm x={wide ? 58 : 72} s={0.95} />
          <rect x={x0} y="96" width={w} height="118" fill={wall} />
          <rect x={x0} y="96" width={w} height="118" fill={shade} />
          <rect x={x0 + 30} y="74" width={w - 60} height="24" fill={wall} />
          <Crenels x={x0 + 30} y={74} w={w - 60} color={wall} />
          <Crenels x={x0} y={96} w={w} color={wall} />
          <rect x={x0} y="150" width={w} height="5" fill={trim} />
          {Array.from({ length: wide ? 4 : 3 }, (_, i) => (
            <Window key={i} x={x0 + 18 + i * (wide ? 50 : 52)} y={108} trim={trim} mashrabiya={i % 2 === 0} />
          ))}
          {Array.from({ length: wide ? 3 : 2 }, (_, i) => (
            <Window key={i} x={x0 + 22 + i * (wide ? 70 : 100) + (i > 0 && wide ? 40 : 0)} y={164} trim={trim} />
          ))}
          <path d={`M${x0 + w / 2 - 16} 214v-36a16 16 0 0 1 32 0v36z`} fill="#3a2a1f" />
          {!wide && <path d={`M${x0 + w - 40} 214v-30a11 11 0 0 1 22 0v30z`} fill="#3a2a1f" opacity=".85" />}
          <rect x="30" y="196" width="340" height="18" fill={wall} opacity=".92" />
          <rect x="30" y="196" width="340" height="3" fill={trim} />
          <rect x={x0 + w / 2 - 22} y="196" width="44" height="18" fill={trim} opacity=".85" />
          <Palm x={wide ? 346 : 330} s={0.8} />
        </>
      );
    }
  }
}

function Interior({ view, wall, trim }: { view: 'living' | 'bedroom'; wall: string; trim: string }) {
  return (
    <>
      <rect width="400" height="260" fill={wall} />
      <path d="M0 190h400v70H0z" fill="#cdb894" />
      <path d="M0 190h400" stroke="#b49c74" strokeWidth="2" />
      {/* window with daylight */}
      <rect x="250" y="40" width="96" height="110" rx="48" fill="#bcd7ec" />
      <path d="M298 40v110M250 95h96" stroke={trim} strokeWidth="4" />
      <path d="M250 150 210 250h190l-54-100z" fill="#fff" opacity=".18" />
      {view === 'living' ? (
        <>
          <rect x="30" y="140" width="200" height="56" rx="10" fill={trim} />
          <rect x="30" y="122" width="200" height="30" rx="10" fill={trim} opacity=".85" />
          {[46, 92, 138, 184].map((x) => (
            <rect key={x} x={x} y="126" width="34" height="22" rx="6" fill="#fff" opacity=".35" />
          ))}
          <g transform="translate(60 214)">
            <rect width="260" height="34" rx="4" fill="#9b2a24" opacity=".85" />
            {Array.from({ length: 13 }, (_, i) => (
              <path key={i} d={`M${i * 20} 34l10-12 10 12z`} fill="#efe6d4" opacity=".8" />
            ))}
          </g>
          <rect x="160" y="170" width="70" height="12" rx="3" fill="#6b4a2c" />
          <path d="M360 190v-80" stroke="#6b4a2c" strokeWidth="4" />
          <path d="M344 110h32l-6-22h-20z" fill="#f4d58a" />
        </>
      ) : (
        <>
          <rect x="30" y="130" width="190" height="80" rx="8" fill="#fff" />
          <rect x="30" y="110" width="190" height="30" rx="8" fill={trim} />
          <rect x="44" y="140" width="70" height="20" rx="8" fill="#e9eef5" />
          <rect x="130" y="140" width="70" height="20" rx="8" fill="#e9eef5" />
          <path d="M30 168h190v42H30z" fill={trim} opacity=".55" />
          <rect x="226" y="164" width="30" height="34" rx="3" fill="#6b4a2c" />
          <circle cx="241" cy="156" r="9" fill="#f4d58a" />
          <rect x="356" y="70" width="40" height="130" fill="#7a5a3a" opacity=".85" />
        </>
      )}
    </>
  );
}

export function PropertyArt({ type, palette, seed, view = 'facade', className, style }: { type: PropertyType; palette: [string, string]; seed: string; view?: View; className?: string; style?: CSSProperties }) {
  const id = useId().replace(/:/g, '');
  const [wall, trim] = palette;
  let body: ReactNode;
  if (view === 'facade') body = (
    <>
      <Sky id={id} />
      <Facade type={type} wall={wall} trim={trim} seed={seed} shade={`url(#${id}shade)`} />
    </>
  );
  else body = <Interior view={view} wall={wall} trim={trim} />;
  return (
    <svg viewBox="0 0 400 260" className={className} style={style} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}shade`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity=".18" />
          <stop offset=".6" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".12" />
        </linearGradient>
      </defs>
      {body}
    </svg>
  );
}

/**
 * Floor plan generated from the listing: reception (majlis), living, kitchen on top;
 * bedrooms with baths between them on the bottom. Areas are split proportionally.
 */
export function FloorPlan({ bedrooms, area, className }: { bedrooms: number; area: number; className?: string }) {
  const { lang } = useI18n();
  const L = (ar: string, en: string) => (lang === 'ar' ? ar : en);
  const W = 400;
  const H = 260;
  const pad = 14;
  const iw = W - pad * 2;
  const ih = H - pad * 2;
  const topH = ih * 0.44;
  const rooms: { x: number; y: number; w: number; h: number; label: string; kind: string }[] = [];
  const top = [
    { f: 0.36, label: L('مجلس', 'Majlis'), kind: 'majlis' },
    { f: 0.38, label: L('صالة', 'Living'), kind: 'living' },
    { f: 0.26, label: L('مطبخ', 'Kitchen'), kind: 'kitchen' },
  ];
  let x = pad;
  for (const t of top) {
    rooms.push({ x, y: pad, w: iw * t.f, h: topH, label: t.label, kind: t.kind });
    x += iw * t.f;
  }
  const beds = Math.max(1, bedrooms);
  const baths = Math.max(1, Math.ceil(beds / 2));
  const unit = iw / (beds + baths * 0.55);
  x = pad;
  let b = 0;
  for (let i = 0; i < beds; i++) {
    rooms.push({ x, y: pad + topH, w: unit, h: ih - topH, label: i === 0 ? L('غرفة رئيسية', 'Master') : L(`غرفة ${i + 1}`, `Bedroom ${i + 1}`), kind: 'bed' });
    x += unit;
    if ((i % 2 === 1 || i === beds - 1) && b < baths) {
      rooms.push({ x, y: pad + topH, w: unit * 0.55, h: ih - topH, label: L('حمام', 'Bath'), kind: 'bath' });
      x += unit * 0.55;
      b++;
    }
  }
  const totalPx = iw * ih;
  const m2 = (r: { w: number; h: number }) => Math.round(((r.w * r.h) / totalPx) * area * 0.88);
  const fill: Record<string, string> = { majlis: 'var(--accent-soft)', living: 'var(--accent-soft)', kitchen: 'var(--amber-soft)', bed: 'var(--green-soft)', bath: 'var(--bg-sunken)' };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label={L('مخطط تقريبي', 'Indicative floor plan')}>
      <rect width={W} height={H} fill="var(--surface)" />
      {rooms.map((r, i) => (
        <g key={i}>
          <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={fill[r.kind]} stroke="var(--text)" strokeWidth="3" />
          <text x={r.x + r.w / 2} y={r.y + r.h / 2 - 4} textAnchor="middle" fontSize={r.kind === 'bath' ? 10 : 13} fontWeight="700" fill="var(--text)" fontFamily="var(--font-body)">
            {r.label}
          </text>
          <text x={r.x + r.w / 2} y={r.y + r.h / 2 + 12} textAnchor="middle" fontSize="10" fill="var(--text-3)" fontFamily="var(--font-body)">
            {m2(r)} {L('م²', 'm²')}
          </text>
          {/* door swing */}
          {r.kind !== 'bath' && <path d={`M${r.x + 10} ${r.y + (r.y > pad ? 0 : r.h)}a16 16 0 0 ${r.y > pad ? 1 : 0} 16 ${r.y > pad ? 16 : -16}`} fill="none" stroke="var(--text-3)" strokeWidth="1.2" />}
        </g>
      ))}
      <rect x={pad} y={pad} width={iw} height={ih} fill="none" stroke="var(--text)" strokeWidth="6" />
      <text x={W - pad - 4} y={H - 3} textAnchor="end" fontSize="9" fill="var(--text-3)" fontFamily="var(--font-body)">
        {L('مخطط تقريبي — ليس للقياس', 'Indicative — not to scale')}
      </text>
    </svg>
  );
}
