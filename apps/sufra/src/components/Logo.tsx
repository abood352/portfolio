/** A neutral initial that stands in for a restaurant mark. */
export function Logo({ name, size = 44 }: { name: string; size?: number }) {
  return (
    <span aria-hidden="true" style={{ display: 'grid', placeItems: 'center', width: size, height: size, flex: 'none', border: '1px solid var(--line-strong)', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: size * 0.48, lineHeight: 1 }}>
      {name.trim().replace(/^ال/, '').slice(0, 1)}
    </span>
  );
}
