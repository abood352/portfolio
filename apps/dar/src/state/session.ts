import { decodeToken, tokenStore } from '@pf/core/auth';
import { useSyncExternalStore } from 'react';
import { api } from '../api/services';
import type { User } from '../api/types';

const USER_KEY = 'dar-user';
let user: User | null = (() => {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw && decodeToken(tokenStore.get()) ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
})();
const listeners = new Set<() => void>();

function setUser(next: User | null) {
  user = next;
  try {
    if (next) localStorage.setItem(USER_KEY, JSON.stringify(next));
    else localStorage.removeItem(USER_KEY);
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

tokenStore.subscribe((t) => {
  if (!t && user) setUser(null);
});

/**
 * Sign-in through the national digital identity (Nafath-style): start with the ID number,
 * the user taps the matching number in their identity app, we poll until approved.
 */
export const session = {
  nafathStart: (nationalId: string) => api.auth.nafathStart(nationalId),
  async nafathPoll(requestId: string, signal: AbortSignal) {
    for (;;) {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const s = await api.auth.nafathStatus(requestId);
      if (s.status === 'approved' && s.token && s.user) {
        tokenStore.set(s.token);
        setUser(s.user);
        return s.user;
      }
      if (s.status !== 'waiting') throw new Error(s.status);
      await new Promise((r) => setTimeout(r, 1200));
    }
  },
  async update(body: { name: string; phone: string }) {
    setUser(await api.auth.updateMe(body));
  },
  async logout() {
    await api.auth.logout().catch(() => null);
    tokenStore.set(null);
    setUser(null);
  },
  async refresh() {
    if (!tokenStore.get()) return;
    try {
      setUser(await api.auth.me());
    } catch {
      tokenStore.set(null);
      setUser(null);
    }
  },
  get user() {
    return user;
  },
};

export function useUser() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => user,
    () => null,
  );
}
