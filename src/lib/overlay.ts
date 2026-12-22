import { useStore } from '../store/useStore';
import { hasOpenDialog } from './dialogStack';

/**
 * True while anything modal sits above the page: the shared project modal, a demo,
 * a case study, or any dialog on the dialog stack (game panel…).
 * The page must ignore their global keyboard / wheel / touch handlers while this is true,
 * and also when the event's `defaultPrevented` is set.
 */
export function overlayOpen(): boolean {
  const s = useStore.getState();
  return (
    hasOpenDialog() ||
    s.activeProject !== null ||
    s.activeDemo !== null ||
    (typeof location !== 'undefined' && /^#(case|demo)\//.test(location.hash))
  );
}

/** Guard for global event handlers on the page. */
export const shouldIgnoreGlobalEvent = (e: Event) => e.defaultPrevented || overlayOpen();
