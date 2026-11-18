import { rng } from '@pf/core/db';

/**
 * Rotating ticket QR (pure). The payload changes every 30 seconds and is bound to the ticket's current code, so a
 * screenshot goes stale and a transferred ticket's old QR stops verifying (the transfer issues a new code).
 *
 *   payload = `SD1.<ticketId>.<window>.<sig>`   window = floor(now / 30 s) in base 36, sig = 6 hex chars
 *
 * The hash is a small deterministic mix (FNV-1a), good enough for a demo: a real system signs with a server secret.
 */
export const QR_WINDOW_MS = 30_000;

export const fnv = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};
const sigOf = (id: string, code: string, win: number) => (fnv(`${id}|${code}|${win}`) >>> 0).toString(16).padStart(8, '0').slice(0, 6);
const windowOf = (now: number) => Math.floor(now / QR_WINDOW_MS);

/** the QR payload shown for a ticket at `now` (epoch ms) */
export function qrFor(ticket: { id: string; code: string }, now: number): string {
  const w = windowOf(now);
  return `SD1.${ticket.id}.${w.toString(36)}.${sigOf(ticket.id, ticket.code, w)}`;
}

export interface ParsedQr {
  ticketId: string;
  window: number;
  sig: string;
}
export function parseQr(payload: string): ParsedQr | null {
  const parts = String(payload ?? '').trim().split('.');
  if (parts.length !== 4 || parts[0] !== 'SD1') return null;
  const window = parseInt(parts[2], 36);
  return Number.isFinite(window) ? { ticketId: parts[1], window, sig: parts[3] } : null;
}

/**
 * `ok` for the current and the previous 30 s window (so a scan just as the code rotates still passes),
 * `expired` for a genuine payload of an older window, `invalid` for anything else (bad signature, other ticket,
 * old code after a transfer, a window in the future).
 */
export function verifyQr(payload: string, ticket: { id: string; code: string }, now: number): 'ok' | 'expired' | 'invalid' {
  const p = parseQr(payload);
  if (!p || p.ticketId !== ticket.id || p.sig !== sigOf(ticket.id, ticket.code, p.window)) return 'invalid';
  const cur = windowOf(now);
  if (p.window > cur) return 'invalid';
  return cur - p.window <= 1 ? 'ok' : 'expired';
}

/** seconds until the payload shown at `now` rotates */
export const qrSecondsLeft = (now: number) => Math.ceil((QR_WINDOW_MS - (now % QR_WINDOW_MS)) / 1000);

/**
 * A decorative QR-look matrix for a payload (25 x 25 by default, with the three finder squares); not decodable.
 * Deterministic: the same payload always draws the same grid, a new window draws a new one.
 */
export function qrMatrix(payload: string, size = 25): boolean[][] {
  const rand = rng(fnv(payload));
  const m: boolean[][] = Array.from({ length: size }, () => Array.from({ length: size }, () => rand() < 0.5));
  const finder = (r0: number, c0: number) => {
    for (let r = -1; r <= 7; r++)
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r, cc = c0 + c;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        const ring = r < 0 || c < 0 || r > 6 || c > 6 ? false : r === 0 || c === 0 || r === 6 || c === 6 ? true : r >= 2 && r <= 4 && c >= 2 && c <= 4;
        m[rr][cc] = ring;
      }
  };
  finder(0, 0);
  finder(0, size - 7);
  finder(size - 7, 0);
  // timing line, like a real QR
  for (let i = 8; i < size - 8; i++) {
    m[6][i] = i % 2 === 0;
    m[i][6] = i % 2 === 0;
  }
  return m;
}
