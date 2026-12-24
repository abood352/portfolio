import { initials } from '../lib/fmt';

/** Doctor avatar: plain initials in the app's own colours (no photos, the same treatment for every doctor). */
export function Monogram({ name, size = 56, className = '' }: { name: string; palette: [string, string]; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={`monogram ${className}`} style={{ flex: 'none', borderRadius: 3 }} aria-hidden="true">
      <rect width="64" height="64" fill="var(--bg-sunken)" />
      <text x="32" y="40" textAnchor="middle" fontSize="23" fontWeight="600" fill="var(--text)" fontFamily="var(--font-display)">
        {initials(name)}
      </text>
    </svg>
  );
}
