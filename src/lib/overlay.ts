import { useStore } from '../store/useStore';
import { hasOpenDialog } from './dialogStack';

/**
 * True while anything modal sits above a view mode: the shared project modal, a demo,
 * a case study, the mode switcher, or any dialog on the dialog stack (game panel, shortcuts…).
 * View modes must ignore their global keyboard / wheel / touch handlers while this is true,
 * and also when the event's `defaultPrevented` is set.
 */
export function overlayOpen(): boolean {
  const s = useStore.getState();
  return (
    hasOpenDialog() ||
    s.activeProject !== null ||
    s.activeDemo !== null ||
    s.modeSwitcherOpen ||
    (typeof location !== 'undefined' && /^#(case|demo)\//.test(location.hash))
  );
}

/** Guard for global event handlers in view modes. */
export const shouldIgnoreGlobalEvent = (e: Event) => e.defaultPrevented || overlayOpen();
