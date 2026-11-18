import { useMemo } from 'react';

/** FNV-1a hash → mulberry32, so the same code always draws the same pattern. */
function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const N = 21;

/** A decorative QR-like grid derived from the appointment code. It is not a scannable code. */
export function CodeGrid({ code, size = 168, label }: { code: string; size?: number; label: string }) {
  const d = useMemo(() => {
    const r = rng(code);
    const inFinder = (x: number, y: number) => (x < 8 && y < 8) || (x >= N - 8 && y < 8) || (x < 8 && y >= N - 8);
    let path = '';
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!inFinder(x, y) && r() > 0.52) path += `M${x} ${y}h1v1h-1z`;
    const finder = (ox: number, oy: number) => `M${ox} ${oy}h7v7h-7zM${ox + 1} ${oy + 1}v5h5v-5zM${ox + 2} ${oy + 2}h3v3h-3z`;
    return path + finder(0, 0) + finder(N - 7, 0) + finder(0, N - 7);
  }, [code]);
  return (
    <svg width={size} height={size} viewBox={`-1 -1 ${N + 2} ${N + 2}`} role="img" aria-label={label} style={{ background: '#fff', borderRadius: 14, padding: 6 }}>
      <path d={d} fill="#1e1b3a" fillRule="evenodd" shapeRendering="crispEdges" />
    </svg>
  );
}
