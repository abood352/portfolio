const points = Array.from({ length: 16 }, (_, i) => {
  const r = i % 2 === 0 ? 11 : 6.4;
  const a = (Math.PI / 8) * i - Math.PI / 2;
  return `${(12 + r * Math.cos(a)).toFixed(2)},${(12 + r * Math.sin(a)).toFixed(2)}`;
}).join(' ');

/** نجمة ثمانية مرسومة بالكود، تتلوّن بـ currentColor. */
export function StarIcon({ className, filled = true }: { className?: string; filled?: boolean }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" focusable="false">
      <polygon points={points} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}
