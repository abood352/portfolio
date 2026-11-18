/**
 * Sold seats are stored as one hex string per section: seat `i` is bit `i & 3` of hex digit `i >> 2`.
 * 6,000 seats are 1.5 KB of JSON instead of an object per seat, which keeps the seed small.
 */
const POP = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];

export const emptyBits = (n: number) => '0'.repeat(Math.ceil(n / 4));

export function bitGet(hex: string, i: number): boolean {
  const d = parseInt(hex[i >> 2] ?? '0', 16);
  return ((d >> (i & 3)) & 1) === 1;
}

export function bitSet(hex: string, i: number, on: boolean): string {
  const k = i >> 2;
  if (hex.length <= k) hex = hex + '0'.repeat(k + 1 - hex.length);
  const d = parseInt(hex[k] ?? '0', 16);
  const next = on ? d | (1 << (i & 3)) : d & ~(1 << (i & 3));
  return hex.slice(0, k) + next.toString(16) + hex.slice(k + 1);
}

export function bitCount(hex: string): number {
  let c = 0;
  for (let i = 0; i < hex.length; i++) c += POP[parseInt(hex[i], 16)];
  return c;
}

export function packBits(bits: boolean[]): string {
  let out = '';
  for (let i = 0; i < bits.length; i += 4) {
    let d = 0;
    for (let j = 0; j < 4; j++) if (bits[i + j]) d |= 1 << j;
    out += d.toString(16);
  }
  return out;
}
