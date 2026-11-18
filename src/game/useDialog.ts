import { useEffect, type RefObject } from 'react';
import { isTopDialog, popDialog, pushDialog } from '../lib/dialogStack';

const FOCUSABLE = 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/** Focuses a still-mounted target, otherwise falls back to the app root so focus is never lost to a stale node. */
function restoreFocus(target: HTMLElement | null | undefined) {
  if (target?.isConnected) {
    target.focus?.();
    if (document.activeElement === target) return;
  }
  const root = document.getElementById('root') ?? document.body;
  if (!root.hasAttribute('tabindex')) root.setAttribute('tabindex', '-1');
  root.focus({ preventScroll: true });
}

/** تركيز أول عنصر، إغلاق بـ Esc وحبس Tab للنافذة العليا فقط، قفل تمرير الصفحة، واستعادة التركيز. */
export function useDialog(ref: RefObject<HTMLElement | null>, onClose: () => void, returnFocusTo?: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const id = Symbol('dialog');
    const previous = document.activeElement as HTMLElement | null;
    const root = ref.current;
    pushDialog(id);
    root?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (!isTopDialog(id)) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        onClose();
      } else if (e.key === 'Tab' && root) {
        const items = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE));
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      popDialog(id);
      restoreFocus(returnFocusTo?.current ?? previous);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
