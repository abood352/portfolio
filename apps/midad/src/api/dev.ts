/**
 * Demo-only knobs beside the shared mock settings (latency, random failures): how fast the "model" types,
 * and whether the next stream should drop half-way (so the interrupted + resume states are reachable).
 */
export interface DevSettings {
  /** ms between streamed chunks */
  paceMs: number;
  /** the next stream is cut after about half its chunks (one-shot) */
  streamFail: boolean;
}
const KEY = 'midad-dev';
const defaults: DevSettings = { paceMs: 35, streamFail: false };

export function readDev(): DevSettings {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return defaults;
  }
}
export function writeDev(p: Partial<DevSettings>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readDev(), ...p }));
  } catch {
    /* ignore */
  }
}
