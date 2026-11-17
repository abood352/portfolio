import { persisted } from './store';

/** Up to three listings side by side; the tray follows the visitor across pages. */
const store = persisted<{ ids: string[] }>('dar-compare', { ids: [] });
export const MAX_COMPARE = 3;

export const compare = {
  toggle(id: string) {
    const { ids } = store.get();
    if (ids.includes(id)) return store.set({ ids: ids.filter((x) => x !== id) }), 'removed';
    if (ids.length >= MAX_COMPARE) return 'full';
    store.set({ ids: [...ids, id] });
    return 'added';
  },
  clear: () => store.set({ ids: [] }),
};
export const useCompare = store.use;
