import { decodeToken, tokenStore } from '@pf/core/auth';
import { useSyncExternalStore } from 'react';
import type { User } from '../api/types';
import { api } from '../api/services';

/**
 * Who is signed in. The token lives in tokenStore (sent as a Bearer header by the HTTP client);
 * the user profile is cached here so the header can render without waiting for /auth/me.
 */
const USER_KEY = 'raff-user';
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

// token cleared elsewhere (expired, 401 from the real API) → sign out here too
tokenStore.subscribe((t) => {
  if (!t && user) setUser(null);
});

export const session = {
  async login(email: string, password: string) {
    const res = await api.auth.login(email, password);
    tokenStore.set(res.token);
    setUser(res.user);
    return res.user;
  },
  async register(body: { name: string; email: string; phone: string; password: string }) {
    const res = await api.auth.register(body);
    tokenStore.set(res.token);
    setUser(res.user);
    return res.user;
  },
  async logout() {
    await api.auth.logout().catch(() => null);
    tokenStore.set(null);
    setUser(null);
  },
  /** re-validate the stored token on startup */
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
