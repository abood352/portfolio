import { useId, type CSSProperties, type ReactNode } from 'react';
import type { FoodArt as Kind } from '../api/types';

/**
 * Every dish is drawn: one flat-illustration system with a soft top light and a contact shadow.
 * `tint` takes the restaurant's brand colour (packaging, cups, bowls), so the same burger looks
 * like it came from a different kitchen. A few hundred bytes each instead of a food photo.
 */
export function FoodArt({ kind, tint = '#ffb800', className, style, title }: { kind: Kind; tint?: string; className?: string; style?: CSSProperties; title?: string }) {
  const id = useId().replace(/:/g, '');
  const gloss = `url(#${id}g)`;
  let art: ReactNode;
  switch (kind) {
    case 'rice':
      art = (
        <>
          <ellipse cx="60" cy="76" rx="48" ry="16" fill="#fff" />
          <ellipse cx="60" cy="74" rx="40" ry="11" fill="#f1e8db" />
          <path d="M24 74c2-22 18-34 36-34s34 12 36 34z" fill="#e8b45d" />
          <path d="M24 74c2-22 18-34 36-34s34 12 36 34z" fill={gloss} />
          {[[40, 58], [52, 52], [66, 55], [78, 62], [46, 66], [72, 68], [58, 64]].map(([x, y], i) => (
            <ellipse key={i} cx={x} cy={y} rx="2.4" ry="1.2" fill="#fff4d6" transform={`rotate(${i * 40} ${x} ${y})`} />
          ))}
          <path d="M48 52c4-10 22-12 28-2 4 6-2 12-12 12-10 0-18-3-16-10z" fill="#9a4f1f" />
          <path d="M50 51c6-6 18-6 22 0" stroke="#c97837" strokeWidth="2" fill="none" strokeLinecap="round" />
          <circle cx="40" cy="64" r="2" fill="#4c9a3c" />
          <circle cx="82" cy="66" r="2" fill="#4c9a3c" />
          <path d="M70 46l6-4M73 49l6-2" stroke="#c9a46a" strokeWidth="2.4" strokeLinecap="round" />
        </>
      );
      break;
    case 'burger':
      art = (
        <>
          <path d="M26 76h68a6 6 0 0 1-6 8H32a6 6 0 0 1-6-8z" fill="#d9913e" />
          <rect x="24" y="64" width="72" height="12" rx="6" fill="#5b2f1a" />
          <path d="M26 64l8 9 8-9 8 9 8-9 8 9 8-9 8 9 8-9z" fill="#f6c443" />
          <path d="M22 62c6-4 10 2 16-2s10 2 16-2 10 2 16-2 10 2 16-2 8 2 12 0l-2 6H24z" fill="#5fb143" />
          <path d="M24 58c0-18 16-26 36-26s36 8 36 26z" fill="#e3a14a" />
          <path d="M24 58c0-18 16-26 36-26s36 8 36 26z" fill={gloss} />
          {[[44, 42], [56, 38], [68, 41], [50, 49], [74, 48], [62, 47]].map(([x, y], i) => (
            <ellipse key={i} cx={x} cy={y} rx="2.6" ry="1.4" fill="#fff6e0" transform={`rotate(${i * 30 - 30} ${x} ${y})`} />
          ))}
          <rect x="56" y="20" width="3" height="16" rx="1.5" fill="#a77b4b" />
          <path d="M59 20h12l-4 4 4 4H59z" fill={tint} />
        </>
      );
      break;
    case 'wrap':
      art = (
        <>
          <path d="M38 92 66 26c6-4 16 0 18 8L58 96c-6 4-16 2-20-4z" fill="#e7c48f" />
          <path d="M66 26c6-4 16 0 18 8l-6 14c-6-6-14-8-22-6z" fill="#f6e2bc" />
          <path d="M60 40c4-6 14-6 18 0l-4 10c-6-4-12-4-18 0z" fill="#5fb143" />
          <path d="M62 34c4-2 10-2 14 1" stroke="#c0592b" strokeWidth="5" strokeLinecap="round" />
          <path d="M44 74 58 44c8 4 16 6 22 6L64 86c-8 4-16 2-20-12z" fill="#fff" />
          <path d="M46 70 56 48c6 3 12 5 18 5" stroke={tint} strokeWidth="5" fill="none" />
          <path d="M44 74 58 44c8 4 16 6 22 6L64 86c-8 4-16 2-20-12z" fill={gloss} />
        </>
      );
      break;
    case 'pizza':
      art = (
        <>
          <circle cx="60" cy="62" r="42" fill="#d99a4a" />
          <circle cx="60" cy="62" r="35" fill="#c9442a" />
          <circle cx="60" cy="62" r="33" fill="#f4cf6a" />
          {[[46, 50], [70, 46], [56, 70], [78, 66], [42, 72], [64, 58]].map(([x, y], i) => (
            <g key={i}>
              <circle cx={x} cy={y} r="6" fill="#b5321f" />
              <circle cx={x - 1.5} cy={y - 1.5} r="2" fill="#d65a42" />
            </g>
          ))}
          <path d="M52 60c2-3 6-3 7 0M71 76c2-3 6-3 7 0" stroke="#3f8f37" strokeWidth="3" strokeLinecap="round" fill="none" />
          <path d="M60 62 94 44a42 42 0 0 1 4 24z" fill="var(--bg, #fff8ee)" />
          <circle cx="60" cy="62" r="42" fill={gloss} />
        </>
      );
      break;
    case 'salad':
      art = (
        <>
          <path d="M18 56h84c0 24-18 38-42 38S18 80 18 56z" fill={tint} />
          <path d="M18 56h84c0 24-18 38-42 38S18 80 18 56z" fill={gloss} />
          <ellipse cx="60" cy="56" rx="42" ry="10" fill="#fff" opacity=".35" />
          {[[34, 50, '#5fb143'], [48, 44, '#7cc35b'], [64, 46, '#4d9a35'], [80, 50, '#6dbb4f'], [56, 52, '#8fd06a']].map(([x, y, c], i) => (
            <path key={i} d={`M${x} ${y}c6-12 18-10 20-2-6 8-14 10-20 2z`} fill={c as string} />
          ))}
          <circle cx="42" cy="52" r="6" fill="#e5492f" />
          <circle cx="74" cy="48" r="5" fill="#e5492f" />
          <circle cx="60" cy="44" r="4" fill="#f6d257" />
          <circle cx="86" cy="54" r="3" fill="#2c2c2c" />
        </>
      );
      break;
    case 'fries':
      art = (
        <>
          {[36, 44, 52, 60, 68, 76, 82].map((x, i) => (
            <rect key={i} x={x} y={18 + (i % 3) * 6} width="7" height="46" rx="2" fill={i % 2 ? '#f2c14e' : '#e9b03b'} transform={`rotate(${(i - 3) * 4} ${x} 70)`} />
          ))}
          <path d="M30 50h60l-8 46H38z" fill={tint} />
          <path d="M30 50h60l-8 46H38z" fill={gloss} />
          <path d="M44 66a16 10 0 0 0 32 0" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".9" />
        </>
      );
      break;
    case 'cup':
      art = (
        <>
          <path d="M48 24c-4-6 4-10 0-16M60 24c-4-6 4-10 0-16M72 24c-4-6 4-10 0-16" stroke="currentColor" strokeOpacity=".22" strokeWidth="3" fill="none" strokeLinecap="round" />
          <rect x="34" y="30" width="52" height="10" rx="4" fill="#3a2a21" />
          <path d="M36 40h48l-6 54H42z" fill="#fff" />
          <path d="M37.5 54h45l-2 22h-41z" fill={tint} />
          <path d="M36 40h48l-6 54H42z" fill={gloss} />
          <circle cx="60" cy="65" r="6" fill="#fff" opacity=".9" />
        </>
      );
      break;
    case 'juice':
      art = (
        <>
          <path d="M66 10 58 40" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
          <path d="M66 10 58 40" stroke={tint} strokeWidth="2" strokeDasharray="4 4" strokeLinecap="round" />
          <path d="M38 32h44l-6 62H44z" fill="#fff" opacity=".55" />
          <path d="M40 46h40l-5 48H45z" fill={tint === '#ffb800' ? '#c98a4b' : tint} />
          <path d="M40 46h40l-5 48H45z" fill={gloss} />
          <rect x="46" y="52" width="10" height="8" rx="2" fill="#fff" opacity=".6" transform="rotate(12 51 56)" />
          <rect x="62" y="62" width="10" height="8" rx="2" fill="#fff" opacity=".5" transform="rotate(-10 67 66)" />
          <path d="M38 32h44" stroke="currentColor" strokeOpacity=".15" strokeWidth="2" />
        </>
      );
      break;
    case 'dessert':
      art = (
        <>
          <ellipse cx="60" cy="78" rx="46" ry="14" fill="#c9cdd2" />
          <ellipse cx="60" cy="74" rx="44" ry="13" fill="#e4e7ea" />
          <ellipse cx="60" cy="68" rx="38" ry="12" fill="#e2702a" />
          <path d="M22 68v-6c0-7 17-12 38-12s38 5 38 12v6c0-7-17-12-38-12s-38 5-38 12z" fill="#ef8a3a" />
          <ellipse cx="60" cy="62" rx="38" ry="12" fill="#f39a45" />
          <ellipse cx="60" cy="62" rx="38" ry="12" fill={gloss} />
          {Array.from({ length: 14 }, (_, i) => (
            <circle key={i} cx={30 + ((i * 37) % 60)} cy={56 + ((i * 13) % 12)} r="2.2" fill="#6aa84f" />
          ))}
          <path d="M44 58c6 2 12 2 18 0" stroke="#fff" strokeWidth="2" opacity=".6" fill="none" />
        </>
      );
      break;
    case 'grill':
      art = (
        <>
          <ellipse cx="60" cy="74" rx="48" ry="16" fill="#fff" />
          {[0, 1].map((k) => (
            <g key={k} transform={`translate(0 ${k * 14}) rotate(-12 60 60)`}>
              <rect x="16" y="56" width="88" height="3" rx="1.5" fill="#9b9b9b" />
              {[26, 42, 58, 74, 88].map((x, i) => (
                <rect key={i} x={x - 6} y="50" width="13" height="14" rx="4" fill={i % 2 ? '#8e3e1c' : i === 2 ? '#4c9a3c' : '#a24a22'} />
              ))}
            </g>
          ))}
          <ellipse cx="60" cy="74" rx="48" ry="16" fill={gloss} />
        </>
      );
      break;
    case 'bowl':
      art = (
        <>
          <ellipse cx="60" cy="54" rx="42" ry="12" fill="#f2d6a0" />
          <path d="M26 52c10 6 58 6 68 0" stroke="#e8c27c" strokeWidth="3" fill="none" />
          <path d="M34 48c8 4 18 4 26 0M54 50c8 4 18 4 26 0" stroke="#f7e6c4" strokeWidth="3" fill="none" />
          <circle cx="44" cy="50" r="8" fill="#fff" />
          <circle cx="44" cy="50" r="4" fill="#f4b23a" />
          <path d="M66 46h14v6H66z" fill="#d48b6a" rx="2" />
          <circle cx="78" cy="54" r="3" fill="#4c9a3c" />
          <path d="M18 54h84c0 20-18 36-42 36S18 74 18 54z" fill={tint} />
          <path d="M18 54h84c0 20-18 36-42 36S18 74 18 54z" fill={gloss} />
          <path d="M84 20 66 50M92 24 70 52" stroke="#8b5e34" strokeWidth="3" strokeLinecap="round" />
        </>
      );
      break;
    case 'sushi':
      art = (
        <>
          <rect x="14" y="76" width="92" height="10" rx="5" fill="#8b5e34" />
          {[30, 60, 90].map((x, i) => (
            <g key={i}>
              <circle cx={x} cy="62" r="15" fill="#20262b" />
              <circle cx={x} cy="62" r="12" fill="#fafafa" />
              <circle cx={x} cy="62" r="6" fill={i === 1 ? '#f08a5d' : '#4caf73'} />
              <circle cx={x - 2} cy="60" r="2" fill="#fff" opacity=".7" />
            </g>
          ))}
          <path d="M90 34c6 2 10 6 10 12" stroke="#e85d75" strokeWidth="5" strokeLinecap="round" fill="none" />
        </>
      );
      break;
    case 'can':
      art = (
        <>
          <rect x="40" y="22" width="40" height="72" rx="8" fill={tint} />
          <rect x="40" y="22" width="40" height="72" rx="8" fill={gloss} />
          <rect x="42" y="18" width="36" height="8" rx="4" fill="#c7c7c7" />
          <rect x="40" y="48" width="40" height="18" fill="#fff" opacity=".85" />
          <path d="M46 57h28" stroke={tint} strokeWidth="4" strokeLinecap="round" />
          <circle cx="48" cy="36" r="3" fill="#fff" opacity=".5" />
        </>
      );
      break;
    case 'pastry':
      art = (
        <>
          <path d="M14 70c10-30 82-30 92 0-10 12-30 4-46 4s-36 8-46-4z" fill="#d48a35" />
          <path d="M30 66c6-18 54-18 60 0" stroke="#b56a24" strokeWidth="3" fill="none" />
          <path d="M42 50c4 10 6 18 4 26M60 44v34M78 50c-4 10-6 18-4 26" stroke="#b56a24" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M14 70c10-30 82-30 92 0-10 12-30 4-46 4s-36 8-46-4z" fill={gloss} />
        </>
      );
      break;
  }
  return (
    <svg viewBox="0 0 120 120" className={className} style={style} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".35" />
          <stop offset=".5" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".18" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="98" rx="38" ry="6" fill="#000" opacity=".12" />
      {art}
    </svg>
  );
}

/** Restaurant logo: brand-coloured monogram tile. */
export function Logo({ name, colors, size = 56 }: { name: string; colors: [string, string]; size?: number }) {
  const letter = name.trim().replace(/^ال/, '').slice(0, 1);
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'grid',
        placeItems: 'center',
        width: size,
        height: size,
        flex: 'none',
        borderRadius: size * 0.3,
        background: colors[0],
        color: colors[1],
        fontFamily: 'var(--font-display)',
        fontWeight: 700,
        fontSize: size * 0.48,
        lineHeight: 1,
        boxShadow: '0 0 0 3px var(--surface), var(--shadow-1)',
      }}
    >
      {letter}
    </span>
  );
}
