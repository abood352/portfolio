import { useId, type CSSProperties, type ReactNode } from 'react';
import type { ArtKind } from '../api/types';

/**
 * Every product is drawn, not photographed: one SVG system in a consistent art direction
 * (soft top-left light, a contact shadow, motifs from Al-Qatt, Sadu and mashrabiya).
 * A few hundred bytes per product instead of a photo, sharp at any size, and the colour
 * swatch on the product page recolours the object live (fills transition in CSS).
 */
function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const target = amount < 0 ? 0 : 255;
  const t = Math.abs(amount);
  const ch = (shift: number) => Math.round(((n >> shift) & 255) * (1 - t) + target * t);
  return `rgb(${ch(16)} ${ch(8)} ${ch(0)})`;
}

const tri = (x: number, y: number, w: number, h: number, up = true) => (up ? `M${x} ${y + h}L${x + w / 2} ${y}L${x + w} ${y + h}Z` : `M${x} ${y}L${x + w / 2} ${y + h}L${x + w} ${y}Z`);

interface ArtProps {
  kind: ArtKind;
  color: string;
  /** secondary colour for patterns */
  accent?: string;
  className?: string;
  style?: CSSProperties;
  title?: string;
  /** a soft arch behind the object (product page, hero) */
  arch?: boolean;
}

export function ProductArt({ kind, color, accent, className, style, title, arch }: ArtProps) {
  const id = useId().replace(/:/g, '');
  const c = color;
  const d1 = shade(c, -0.22);
  const d2 = shade(c, -0.42);
  const l1 = shade(c, 0.28);
  const a = accent ?? (isLight(c) ? '#8a231e' : '#efe6d4');
  const f = (fill: string): CSSProperties => ({ fill, transition: 'fill 420ms cubic-bezier(.16,1,.3,1)' });
  const body = (path: string, extra?: ReactNode) => (
    <>
      <path d={path} style={f(c)} />
      <path d={path} fill={`url(#${id}g)`} />
      {extra}
    </>
  );

  let art: ReactNode;
  switch (kind) {
    case 'vase':
      art = body('M88 40h24v8q0 7-5 12q25 18 25 56q0 34-21 52H89q-21-18-21-52q0-38 25-56q-5-5-5-12z', (
        <>
          <ellipse cx="100" cy="41" rx="12" ry="3.4" style={f(d2)} />
          <path d="M71 112q29 9 58 0" stroke={a} strokeWidth="3" fill="none" opacity=".75" />
          <path d="M73 124q27 8 54 0" stroke={a} strokeWidth="1.6" fill="none" opacity=".5" />
        </>
      ));
      break;
    case 'jar':
      art = body('M80 52h40q0 9-6 15q32 14 32 50q0 33-25 51H79q-25-18-25-51q0-36 32-50q-6-6-6-15z', (
        <>
          <ellipse cx="100" cy="52" rx="20" ry="4.5" style={f(d2)} />
          <path d="M84 70q-22 0-26 20" stroke={d1} strokeWidth="6" fill="none" strokeLinecap="round" style={{ stroke: d1 }} />
          <path d="M116 70q22 0 26 20" stroke={d1} strokeWidth="6" fill="none" strokeLinecap="round" />
          <path d="M60 118h80" stroke={a} strokeWidth="2.4" strokeDasharray="6 5" opacity=".6" />
        </>
      ));
      break;
    case 'mug':
      art = (
        <>
          <path d="M128 98q26 0 26 24t-26 24" stroke={d1} strokeWidth="9" fill="none" strokeLinecap="round" style={{ stroke: d1, transition: 'stroke 420ms' }} />
          {body('M62 84h68v66q0 18-18 18H80q-18 0-18-18z', <ellipse cx="96" cy="84" rx="34" ry="6" style={f(d2)} />)}
          <path d="M84 62q-6-8 0-16M98 62q-6-8 0-16M112 62q-6-8 0-16" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity=".28" />
        </>
      );
      break;
    case 'bowl':
      art = body('M36 104h128q0 56-64 64q-64-8-64-64z', (
        <>
          <ellipse cx="100" cy="104" rx="64" ry="11" style={f(d2)} />
          <ellipse cx="100" cy="106" rx="56" ry="7" style={f(d1)} />
          {Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={tri(46 + i * 12, 114 + Math.abs(4 - i) * 0.6, 10, 9, i % 2 === 0)} fill={a} opacity=".8" />
          ))}
        </>
      ));
      break;
    case 'plate':
      art = (
        <>
          <ellipse cx="100" cy="132" rx="80" ry="33" style={f(d1)} />
          <ellipse cx="100" cy="128" rx="80" ry="32" style={f(c)} />
          <ellipse cx="100" cy="128" rx="80" ry="32" fill={`url(#${id}g)`} />
          <ellipse cx="100" cy="129" rx="56" ry="21" style={f(l1)} />
          {Array.from({ length: 16 }, (_, i) => {
            const t = (i / 16) * Math.PI * 2;
            const x = 100 + Math.cos(t) * 68;
            const y = 128 + Math.sin(t) * 26.5;
            return <path key={i} d={tri(x - 4.5, y - 4, 9, 8, i % 2 === 0)} fill={i % 3 === 0 ? a : d2} opacity=".85" />;
          })}
          <ellipse cx="100" cy="129" rx="20" ry="7.5" fill={a} opacity=".35" />
        </>
      );
      break;
    case 'basket':
      art = (
        <>
          <path d="M66 86q34-58 68 0" stroke={d2} strokeWidth="6" fill="none" style={{ stroke: d2, transition: 'stroke 420ms' }} />
          <clipPath id={`${id}c`}>
            <path d="M50 84h100l-12 84H62z" />
          </clipPath>
          <g clipPath={`url(#${id}c)`}>
            <rect x="40" y="80" width="120" height="92" style={f(c)} />
            {Array.from({ length: 8 }, (_, i) => (
              <rect key={i} x="40" y={88 + i * 11} width="120" height="5" style={f(i % 3 === 1 ? a : d1)} opacity={i % 3 === 1 ? 0.85 : 0.55} />
            ))}
            {Array.from({ length: 12 }, (_, i) => (
              <rect key={i} x={46 + i * 10} y="80" width="2" height="92" fill={d2} opacity=".25" />
            ))}
            <rect x="40" y="80" width="120" height="92" fill={`url(#${id}g)`} />
          </g>
          <rect x="48" y="80" width="104" height="8" rx="4" style={f(d1)} />
        </>
      );
      break;
    case 'tray':
      art = (
        <>
          <ellipse cx="100" cy="136" rx="82" ry="28" style={f(d2)} />
          <ellipse cx="100" cy="131" rx="82" ry="28" style={f(c)} />
          <ellipse cx="100" cy="131" rx="82" ry="28" fill={`url(#${id}g)`} />
          <ellipse cx="100" cy="131" rx="70" ry="23" fill="none" stroke={d1} strokeWidth="2" />
          <ellipse cx="100" cy="131" rx="58" ry="19" fill="none" stroke={a} strokeWidth="1.4" strokeDasharray="3 4" opacity=".7" />
          <g transform="translate(100 131) scale(1 .34)">
            <rect x="-26" y="-26" width="52" height="52" fill="none" stroke={d2} strokeWidth="4" />
            <rect x="-26" y="-26" width="52" height="52" fill="none" stroke={d2} strokeWidth="4" transform="rotate(45)" />
            <circle r="9" fill={a} opacity=".7" />
          </g>
        </>
      );
      break;
    case 'cushion':
      art = (
        <g transform="rotate(-4 100 120)">
          <clipPath id={`${id}c`}>
            <path d="M48 74q52-10 104 0q8 46 0 92q-52 10-104 0q-8-46 0-92z" />
          </clipPath>
          <g clipPath={`url(#${id}c)`}>
            <rect x="30" y="60" width="140" height="120" style={f(c)} />
            <rect x="30" y="100" width="140" height="24" fill="#efe6d4" opacity=".92" />
            {Array.from({ length: 10 }, (_, i) => (
              <path key={i} d={tri(34 + i * 14, 102, 14, 20, i % 2 === 0)} fill="#231d19" opacity=".85" />
            ))}
            <rect x="30" y="86" width="140" height="6" fill={a} opacity=".8" />
            <rect x="30" y="132" width="140" height="6" fill={a} opacity=".8" />
            <rect x="30" y="148" width="140" height="3" style={f(d2)} />
            <rect x="30" y="60" width="140" height="120" fill={`url(#${id}g)`} />
          </g>
          {[
            [48, 74],
            [152, 74],
            [48, 166],
            [152, 166],
          ].map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r="4" style={f(d2)} />
          ))}
        </g>
      );
      break;
    case 'rug':
      art = (
        <>
          <clipPath id={`${id}c`}>
            <path d="M44 66h112l18 98H26z" />
          </clipPath>
          <g clipPath={`url(#${id}c)`}>
            <rect x="20" y="60" width="160" height="110" style={f(c)} />
            {[78, 140].map((y) => (
              <g key={y}>
                <rect x="20" y={y} width="160" height="14" fill="#efe6d4" opacity=".9" />
                {Array.from({ length: 12 }, (_, i) => (
                  <path key={i} d={tri(22 + i * 14, y + 1, 14, 12, i % 2 === 0)} fill="#231d19" opacity=".85" />
                ))}
              </g>
            ))}
            {Array.from({ length: 5 }, (_, i) => (
              <path key={i} d={`M${48 + i * 26} 116l10-10 10 10-10 10z`} fill={a} opacity=".85" />
            ))}
            <rect x="20" y="60" width="160" height="110" fill={`url(#${id}g)`} />
          </g>
          {Array.from({ length: 20 }, (_, i) => (
            <path key={i} d={`M${28 + i * 7.6} 164v8`} stroke={d1} strokeWidth="1.6" />
          ))}
        </>
      );
      break;
    case 'dallah':
      art = (
        <>
          <path d="M118 96c26 0 26 52 6 56" stroke={d2} strokeWidth="6" fill="none" strokeLinecap="round" style={{ stroke: d2, transition: 'stroke 420ms' }} />
          {body('M81 142C62 128 54 98 44 70l-8-6l13 3c9 26 18 50 36 62z')}
          {body('M74 160c-3-22 10-36 18-42h16c8 6 21 20 18 42z')}
          <rect x="70" y="158" width="60" height="10" rx="3" style={f(d1)} />
          <rect x="90" y="104" width="20" height="15" style={f(d1)} />
          {body('M86 105c-2-14 6-24 14-26c8 2 16 12 14 26z')}
          {body('M88 80q12-26 24 0z')}
          <circle cx="100" cy="52" r="4.5" style={f(d1)} />
          <path d="M80 140h40M78 148h44" stroke={a} strokeWidth="1.4" opacity=".55" />
        </>
      );
      break;
    case 'finjan': {
      const cup = (x: number, y: number, s: number) => (
        <g transform={`translate(${x} ${y}) scale(${s})`}>
          <path d="M-20 0h40q-2 26-20 30q-18-4-20-30z" style={f(c)} />
          <path d="M-20 0h40q-2 26-20 30q-18-4-20-30z" fill={`url(#${id}g)`} />
          <ellipse rx="20" ry="4" style={f(d1)} />
          <path d="M-17 8h34" stroke={a} strokeWidth="2.4" opacity=".8" />
        </g>
      );
      art = (
        <>
          <ellipse cx="100" cy="160" rx="74" ry="12" style={f(d2)} opacity=".5" />
          {cup(64, 118, 1)}
          {cup(136, 118, 1)}
          {cup(100, 128, 1.15)}
        </>
      );
      break;
    }
    case 'burner':
      art = (
        <>
          <path d="M88 70q-10-12 0-24q8-10 0-20M108 74q-8-10 0-20q6-8 0-16" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" opacity=".25" />
          {body('M62 86h76l-12 30H74z', <ellipse cx="100" cy="86" rx="38" ry="6" style={f(d2)} />)}
          <path d="M84 116h32l-4 22H88z" style={f(d1)} />
          {body('M68 138h64v30H68z')}
          {[0, 1, 2, 3, 4].map((i) => (
            <circle key={i} cx={76 + i * 12} cy={153} r="3" fill="#ffffff" opacity=".75" />
          ))}
          <path d="M68 144h64M68 162h64" stroke={a} strokeWidth="1.6" opacity=".7" />
        </>
      );
      break;
    case 'candle':
      art = (
        <>
          <radialGradient id={`${id}fl`}>
            <stop offset="0" stopColor="#ffd88a" stopOpacity=".9" />
            <stop offset="1" stopColor="#ffd88a" stopOpacity="0" />
          </radialGradient>
          <circle cx="100" cy="66" r="34" fill={`url(#${id}fl)`} />
          <path d="M100 52q-8 12 0 22q8-10 0-22z" fill="#f2a444" />
          <path d="M100 74v14" stroke="#231d19" strokeWidth="2" />
          <rect x="66" y="90" width="68" height="78" rx="10" fill="#ffffff" opacity=".35" stroke="currentColor" strokeOpacity=".16" />
          <path d="M70 108h60v50q0 6-6 6H76q-6 0-6-6z" style={f(c)} />
          <path d="M70 108h60v50q0 6-6 6H76q-6 0-6-6z" fill={`url(#${id}g)`} />
          <ellipse cx="100" cy="108" rx="30" ry="4" style={f(l1)} />
          <rect x="78" y="128" width="44" height="18" rx="2" fill="#efe6d4" opacity=".92" />
          <path d="M84 137h32" stroke={d2} strokeWidth="2" />
        </>
      );
      break;
    case 'lantern':
      art = (
        <>
          <radialGradient id={`${id}fl`}>
            <stop offset="0" stopColor="#ffcf7a" stopOpacity=".95" />
            <stop offset=".7" stopColor="#ffb64d" stopOpacity=".35" />
            <stop offset="1" stopColor="#ffb64d" stopOpacity="0" />
          </radialGradient>
          <path d="M92 40q8-14 16 0" stroke={d2} strokeWidth="4" fill="none" />
          {body('M84 44h32l18 28H66z')}
          <rect x="70" y="72" width="60" height="80" style={f(d2)} />
          <rect x="74" y="76" width="52" height="72" fill={`url(#${id}fl)`} />
          <g opacity=".95">
            {Array.from({ length: 5 }, (_, r) =>
              Array.from({ length: 4 }, (_, col) => <path key={`${r}-${col}`} d={`M${80 + col * 13} ${82 + r * 14}l6-6 6 6-6 6z`} fill="none" stroke={c} strokeWidth="2.6" style={{ stroke: c, transition: 'stroke 420ms' }} />),
            )}
          </g>
          <rect x="70" y="72" width="60" height="80" fill={`url(#${id}g)`} opacity=".6" />
          {body('M64 152h72l-8 16H72z')}
        </>
      );
      break;
  }

  return (
    <svg viewBox="0 0 200 200" className={className} style={style} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity=".34" />
          <stop offset=".45" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="1" stopColor="#000000" stopOpacity=".28" />
        </linearGradient>
      </defs>
      {arch && <path d="M40 176V86a60 60 0 0 1 120 0v90z" fill="currentColor" opacity=".05" />}
      <ellipse cx="100" cy="170" rx="58" ry="7" fill="#000000" opacity=".14" />
      {art}
    </svg>
  );
}

function isLight(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 160;
}
