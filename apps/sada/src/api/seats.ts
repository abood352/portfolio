import type { SeatState } from './types';
import { locateSeat, rowStarts, seatFlags, seatRef, type Section, type Venue } from './venues';

/**
 * Seat-selection rules (pure): best-available, orphan-seat detection and the wheelchair companion rule.
 * They read seat state through `Inventory`, so the mock server and the sanity script feed them the same way.
 */
export interface Inventory {
  /** state of the seat at `idx` of the section: f free, h held by someone else, s sold, m held by the requester */
  state(sectionId: string, idx: number): SeatState;
}

/** a seat the requester can take right now (their own held seats count as free: re-holding replaces them) */
const isFree = (inv: Inventory, sectionId: string, idx: number) => {
  const s = inv.state(sectionId, idx);
  return s === 'f' || s === 'm';
};

/**
 * Seats that would be left alone between two unavailable seats in a row (a single seat nobody can sit next to)
 * as a result of taking `selected`. Only seats beside the selection are considered, and a seat that was already
 * isolated before is not blamed on this selection. Row ends count as walls, not as neighbours.
 */
export function orphanSeats(venue: Venue, inv: Inventory, selected: string[]): string[] {
  const chosen = new Set(selected);
  const out = new Set<string>();
  for (const ref of selected) {
    const loc = locateSeat(venue, ref);
    if (!loc) continue;
    const { section, rowIndex } = loc;
    const row = section.rows[rowIndex];
    const base = rowStarts(section)[rowIndex];
    const taken = (n: number, withSelection: boolean) => {
      if (n < 1 || n > row.seats) return false; // wall: not a taken seat
      const r = seatRef(section.id, row.label, n);
      if (withSelection && chosen.has(r)) return true;
      return !isFree(inv, section.id, base + n - 1);
    };
    for (let q = loc.n - 2; q <= loc.n + 2; q++) {
      if (q < 2 || q > row.seats - 1) continue;
      const qRef = seatRef(section.id, row.label, q);
      if (chosen.has(qRef) || !isFree(inv, section.id, base + q - 1)) continue;
      const nowIsolated = taken(q - 1, true) && taken(q + 1, true);
      const wasIsolated = taken(q - 1, false) && taken(q + 1, false);
      if (nowIsolated && !wasIsolated) out.add(qRef);
    }
  }
  return [...out];
}

/** wheelchair spaces in `selected` that have no neighbouring non-wheelchair seat in the same selection */
export function missingCompanions(venue: Venue, selected: string[]): string[] {
  const refs = new Set(selected);
  const bad: string[] = [];
  for (const ref of selected) {
    const loc = locateSeat(venue, ref);
    if (!loc) continue;
    const f = seatFlags(venue, loc.section.id, loc.rowIndex, loc.n);
    if (!f.acc) continue;
    const near = [loc.n - 1, loc.n + 1].some((n) => {
      const r = seatRef(loc.section.id, loc.row, n);
      if (!refs.has(r)) return false;
      const l2 = locateSeat(venue, r);
      return !!l2 && !seatFlags(venue, l2.section.id, l2.rowIndex, l2.n).acc;
    });
    if (!near) bad.push(ref);
  }
  return bad;
}

export interface BestPick {
  sectionId: string;
  seats: string[];
  split: boolean;
}

interface Win {
  rowIndex: number;
  start: number; // 0-based position in the row
  size: number;
  score: number;
}

/**
 * The best N seats among `sections`: one contiguous run in a single row, else the best split across two neighbouring
 * rows. "Best" = better price class first (lower `rank`), then closer to the front, then closer to the row's centre,
 * with a penalty for leaving an orphan seat. Family groups prefer the family sections.
 * Wheelchair spaces are only handed out when `accessible` is set, and then together with a companion seat.
 */
export function bestAvailable(venue: Venue, sections: Section[], inv: Inventory, count: number, group: 'adults' | 'families', accessible = false): BestPick | null {
  // a wheelchair space always travels with a companion seat, so an accessible search is never for a lone seat
  if (accessible) count = Math.max(count, 2);
  let best: { score: number; pick: BestPick } | null = null;
  const consider = (score: number, pick: BestPick) => {
    if (!best || score < best.score) best = { score, pick };
  };

  for (const sec of sections) {
    if (sec.kind !== 'seats') continue;
    if (sec.audience === 'families' && group !== 'families') continue;
    const starts = rowStarts(sec);
    const secScore = sec.rank * 1000 - (group === 'families' && sec.audience === 'families' ? 500_000 : 0);
    // free runs usable by this buyer, per row
    const usable = (ri: number, n: number) => {
      const acc = seatFlags(venue, sec.id, ri, n).acc;
      return isFree(inv, sec.id, starts[ri] + n - 1) && (accessible || !acc);
    };
    const windows = (ri: number, size: number): Win[] => {
      const row = sec.rows[ri];
      const out: Win[] = [];
      for (let s = 1; s + size - 1 <= row.seats; s++) {
        let ok = true;
        let hasAcc = false;
        for (let n = s; n < s + size; n++) {
          if (!usable(ri, n)) {
            ok = false;
            break;
          }
          if (seatFlags(venue, sec.id, ri, n).acc) hasAcc = true;
        }
        if (!ok || (accessible && !hasAcc)) continue;
        const refs = Array.from({ length: size }, (_, i) => seatRef(sec.id, row.label, s + i));
        const orphans = orphanSeats(venue, inv, refs).length;
        const centre = Math.abs(s - 1 + (size - 1) / 2 - (row.seats - 1) / 2);
        out.push({ rowIndex: ri, start: s, size, score: ri * 20 + centre + orphans * 40 });
      }
      return out;
    };
    const toRefs = (w: Win) => Array.from({ length: w.size }, (_, i) => seatRef(sec.id, sec.rows[w.rowIndex].label, w.start + i));

    for (let ri = 0; ri < sec.rows.length; ri++)
      for (const w of windows(ri, count)) consider(secScore + w.score, { sectionId: sec.id, seats: toRefs(w), split: false });
  }
  if (best) return (best as { pick: BestPick }).pick;
  if (accessible || count < 2) return null;

  // no contiguous run anywhere: split across two neighbouring rows of one section
  for (const sec of sections) {
    if (sec.kind !== 'seats') continue;
    if (sec.audience === 'families' && group !== 'families') continue;
    const starts = rowStarts(sec);
    const secScore = sec.rank * 1000 - (group === 'families' && sec.audience === 'families' ? 500_000 : 0);
    const runs = (ri: number, size: number) => {
      const row = sec.rows[ri];
      const out: { s: number; col: number }[] = [];
      for (let s = 1; s + size - 1 <= row.seats; s++) {
        let ok = true;
        for (let n = s; n < s + size && ok; n++) ok = isFree(inv, sec.id, starts[ri] + n - 1) && !seatFlags(venue, sec.id, ri, n).acc;
        if (ok) out.push({ s, col: row.offset + s - 1 });
      }
      return out;
    };
    for (let ri = 0; ri + 1 < sec.rows.length; ri++)
      for (let k = Math.ceil(count / 2); k < count; k++) {
        const a = runs(ri, k);
        const b = runs(ri + 1, count - k);
        for (const x of a)
          for (const y of b) {
            const overlap = x.col <= y.col + (count - k) - 1 && y.col <= x.col + k - 1;
            if (!overlap) continue;
            const score = secScore + ri * 20 + Math.abs(x.col - y.col) + 200;
            const refs = [
              ...Array.from({ length: k }, (_, i) => seatRef(sec.id, sec.rows[ri].label, x.s + i)),
              ...Array.from({ length: count - k }, (_, i) => seatRef(sec.id, sec.rows[ri + 1].label, y.s + i)),
            ];
            consider(score, { sectionId: sec.id, seats: refs, split: true });
          }
      }
  }
  return best ? (best as { pick: BestPick }).pick : null;
}
