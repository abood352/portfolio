import { useSyncExternalStore } from 'react';
import { api, StreamInterrupted } from '../api/services';
import type { StreamHandle } from '../api/types';

/**
 * The one answer being written right now. The chat page subscribes to it, shows `text` growing, and calls
 * `stop()` for the stop button or `resume()` after an interruption.
 */
export type RunStatus = 'idle' | 'streaming' | 'interrupted' | 'stopped' | 'done' | 'error';
export interface Run {
  conversationId: string | null;
  messageId: string | null;
  text: string;
  status: RunStatus;
  /** chunks received so far (the resume offset) */
  received: number;
  error?: string;
}

const IDLE: Run = { conversationId: null, messageId: null, text: '', status: 'idle', received: 0 };
let run: Run = IDLE;
let ctrl: AbortController | null = null;
/** generation id: every start/resume/reset bumps it, and writes from an older generation are dropped */
let gen = 0;
const listeners = new Set<() => void>();
const set = (p: Partial<Run>, g: number = gen) => {
  if (g !== gen) return;
  run = { ...run, ...p };
  listeners.forEach((l) => l());
};

async function pump(messageId: string, from: number, g: number) {
  const mine = new AbortController();
  ctrl = mine;
  const signal = mine.signal;
  set({ status: 'streaming', error: undefined }, g);
  try {
    for await (const { chunk } of api.chat.stream(messageId, { signal, from })) set({ text: run.text + chunk, received: run.received + 1 }, g);
    set({ status: signal.aborted ? 'stopped' : 'done' }, g);
  } catch (e) {
    if (e instanceof StreamInterrupted) set({ status: 'interrupted', error: e.code }, g);
    else set({ status: 'error', error: (e as Error).message }, g);
  }
}

export const chatRun = {
  get: () => run,
  /** begin streaming the answer of a handle returned by send / regenerate / edit / template run */
  start(h: StreamHandle) {
    ctrl?.abort();
    const g = ++gen;
    if (h.refused) {
      set({ ...IDLE, conversationId: h.conversationId, messageId: h.message.id, text: h.message.content, status: 'done' }, g);
      return Promise.resolve();
    }
    set({ ...IDLE, conversationId: h.conversationId, messageId: h.message.id }, g);
    return pump(h.message.id, 0, g);
  },
  stop() {
    ctrl?.abort();
  },
  resume() {
    if (run.messageId && run.status === 'interrupted') {
      ctrl?.abort();
      return pump(run.messageId, run.received, ++gen);
    }
    return Promise.resolve();
  },
  reset() {
    ctrl?.abort();
    set({ ...IDLE }, ++gen);
  },
  use: () =>
    useSyncExternalStore(
      (l) => (listeners.add(l), () => void listeners.delete(l)),
      () => run,
      () => IDLE,
    ),
};
