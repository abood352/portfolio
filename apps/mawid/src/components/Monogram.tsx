import { useId } from 'react';
import { initials } from '../lib/fmt';

/**
 * Doctor avatar: initials on a soft gradient from the clinic palette, with a faint
 * cross motif. No photos and no silhouettes, so it reads the same for every doctor.
 */
export function Monogram({ name, palette, size = 56, className = '' }: { name: string; palette: [string, string]; size?: number; className?: string }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} style={{ flex: 'none', borderRadius: size * 0.3 }} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={palette[0]} />
          <stop offset="1" stopColor={palette[1]} />
        </linearGradient>
      </defs>
      <rect width="64" height="64" fill={`url(#${id})`} />
      <path d="M46 6v14M39 13h14" stroke="#fff" strokeOpacity=".28" strokeWidth="3" strokeLinecap="round" />
      <path d="M-4 52c14-10 26-10 40 0s26 8 36-2" stroke="#fff" strokeOpacity=".14" strokeWidth="6" fill="none" />
      <text x="32" y="40" textAnchor="middle" fontSize="23" fontWeight="700" fill="#fff" fontFamily="var(--font-display)">
        {initials(name)}
      </text>
    </svg>
  );
}
