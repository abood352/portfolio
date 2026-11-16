import { toast } from '@pf/core/react/toast';
import { useSyncExternalStore } from 'react';
import { api } from '../api/services';
import { session } from './session';

/**
 * Wishlist with optimistic updates: the heart fills instantly, the API call follows,
 * and a failure rolls the heart back with a message. Guests keep a local list that is
 * merged into their account when they sign in.
 */
const KEY = 'raff-wishlist-guest';
const SERVER_IDS = new Set<string>();
let ids = new Set<string>(readGuest());
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function readGuest(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
}
function saveGuest() {
  try {
    localStorage.setItem(KEY, JSON.stringify([...ids]));
  } catch {
    /* ignore */
  }
}

export const wishlist = {
  has: (id: string) => ids.has(id),
  async load() {
    if (!session.user) {
      ids = new Set(readGuest());
      return emit();
    }
    const guest = readGuest();
    const server = await api.me.wishlist().catch(() => []);
    ids = new Set([...server.map((p) => p.id), ...guest]);
    emit();
    if (guest.length) {
      await Promise.all(guest.map((id) => api.me.like(id).catch(() => null)));
      localStorage.removeItem(KEY);
    }
  },
  async toggle(id: string, labels: { added: string; removed: string; failed: string }) {
    const had = ids.has(id);
    ids = new Set(ids);
    if (had) ids.delete(id);
    else ids.add(id);
    emit();
    if (!session.user) {
      saveGuest();
      toast(had ? labels.removed : labels.added, { tone: 'info' });
      return;
    }
    try {
      await (had ? api.me.unlike(id) : api.me.like(id));
      toast(had ? labels.removed : labels.added, { tone: 'info' });
    } catch {
      ids = new Set(ids);
      if (had) ids.add(id);
      else ids.delete(id);
      emit();
      toast(labels.failed, { tone: 'err' });
    }
  },
};

export function useWishlist() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => ids,
    () => SERVER_IDS,
  );
}
