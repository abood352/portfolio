import { Skeleton } from '../components/ui';
import { ProductCardSkeleton } from '../components/ProductCard';
import p from './pages.module.css';

/** Shown while a page chunk downloads: the page's rough shape, never a blank screen. */
export function PageFallback({ admin }: { admin?: boolean }) {
  if (admin) {
    return (
      <div className={p.fallbackAdmin} aria-busy="true">
        <Skeleton w={220} h={28} />
        <div className={p.grid4}>
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} h={110} r={16} />
          ))}
        </div>
        <Skeleton h={300} r={16} />
      </div>
    );
  }
  return (
    <div className="container" aria-busy="true" style={{ paddingTop: 32 }}>
      <Skeleton w={260} h={34} />
      <div className={p.productGrid} style={{ marginTop: 28 }}>
        {Array.from({ length: 4 }, (_, i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
