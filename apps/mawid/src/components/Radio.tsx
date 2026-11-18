import { useRef, type KeyboardEvent, type ReactNode } from 'react';

export interface RadioOption<T extends string> {
  value: T;
  node: ReactNode;
  disabled?: boolean;
  label?: string;
}

/**
 * An accessible radiogroup: one tab stop, arrow keys move the selection (direction-aware),
 * disabled options are skipped. Styling is up to the caller (`className` / `itemClass`).
 */
export function RadioGroup<T extends string>({
  label,
  value,
  onChange,
  options,
  className = '',
  itemClass = '',
}: {
  label: string;
  value: T | null;
  onChange: (v: T) => void;
  options: RadioOption<T>[];
  className?: string;
  itemClass?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
  const current = options.findIndex((o) => o.value === value && !o.disabled);
  const tabbable = current >= 0 ? current : enabled[0];

  const move = (from: number, step: 1 | -1) => {
    const pos = enabled.indexOf(from);
    const next = enabled[(pos + step + enabled.length) % enabled.length];
    if (next === undefined) return;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  const onKey = (e: KeyboardEvent, i: number) => {
    const rtl = document.documentElement.dir === 'rtl';
    if (e.key === 'ArrowDown' || e.key === (rtl ? 'ArrowLeft' : 'ArrowRight')) move(i, 1);
    else if (e.key === 'ArrowUp' || e.key === (rtl ? 'ArrowRight' : 'ArrowLeft')) move(i, -1);
    else return;
    e.preventDefault();
  };

  return (
    <div role="radiogroup" aria-label={label} className={className}>
      {options.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          aria-label={o.label}
          disabled={o.disabled}
          tabIndex={i === tabbable ? 0 : -1}
          className={itemClass}
          onClick={() => onChange(o.value)}
          onKeyDown={(e) => onKey(e, i)}
        >
          {o.node}
        </button>
      ))}
    </div>
  );
}
