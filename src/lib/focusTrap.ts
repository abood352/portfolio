const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]';

/** In the tab order and actually reachable: not tabindex=-1, not inert, not display:none / visibility:hidden. */
function isTabbable(el: HTMLElement): boolean {
  if (el.tabIndex < 0 || el.closest('[inert]')) return false;
  if (el.getClientRects().length === 0) return false;
  return getComputedStyle(el).visibility !== 'hidden';
}

/**
 * Keeps Tab / Shift+Tab inside `root` by wrapping at its edges (same behaviour as the trap in
 * game/useDialog). Call it from a keydown handler; it ignores every key except Tab.
 * Focus that was dropped onto <body> is pulled back in; focus sitting on a real element
 * outside `root` is left alone, so a layer stacked above keeps working.
 */
export function trapTab(e: KeyboardEvent, root: HTMLElement): void {
  if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey) return;
  const items = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(isTabbable);
  if (!items.length) {
    e.preventDefault();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement;

  if (!active || active === document.body) {
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
    return;
  }
  if (!root.contains(active)) return;

  // Position-based so it also wraps when focus sits on a non-tabbable node (e.g. a collected star).
  const side = e.shiftKey ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING;
  const hasNext = items.some((el) => el !== active && (active.compareDocumentPosition(el) & side) !== 0);
  if (hasNext) return;
  e.preventDefault();
  (e.shiftKey ? last : first).focus();
}
