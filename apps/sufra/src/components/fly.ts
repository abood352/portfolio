/**
 * "Fly to cart": a dot in the product's colour arcs from the button to the cart icon,
 * then the cart counter bumps. Pure Web Animations API, skipped under reduced motion.
 */
export function flyToCart(from: Element | null, color: string) {
  const target = document.getElementById('cart-button');
  if (!from || !target || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const dot = document.createElement('div');
  const size = 18;
  Object.assign(dot.style, {
    position: 'fixed',
    zIndex: '90',
    left: `${a.left + a.width / 2 - size / 2}px`,
    top: `${a.top + a.height / 2 - size / 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: '50%',
    background: color,
    boxShadow: '0 0 0 3px rgb(255 255 255 / .8), 0 6px 16px rgb(0 0 0 / .25)',
    pointerEvents: 'none',
  });
  document.body.appendChild(dot);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const lift = Math.min(-80, dy - 120);
  dot
    .animate(
      [
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        { transform: `translate(${dx * 0.45}px, ${lift}px) scale(1.15)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${dx}px, ${dy}px) scale(.35)`, opacity: 0.4 },
      ],
      { duration: 720, easing: 'cubic-bezier(.5,0,.2,1)' },
    )
    .finished.finally(() => dot.remove());
}
