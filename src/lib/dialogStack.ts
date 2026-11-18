/** Tracks open modal dialogs so only the topmost reacts to Esc/Tab, and locks body scroll while any is open. */
const stack: symbol[] = [];
let prevOverflow = '';

export function pushDialog(id: symbol) {
  if (stack.length === 0 && typeof document !== 'undefined') {
    prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  stack.push(id);
}

export function popDialog(id: symbol) {
  const i = stack.lastIndexOf(id);
  if (i !== -1) stack.splice(i, 1);
  if (stack.length === 0 && typeof document !== 'undefined') document.body.style.overflow = prevOverflow;
}

export const isTopDialog = (id: symbol) => stack[stack.length - 1] === id;
export const hasOpenDialog = () => stack.length > 0;
