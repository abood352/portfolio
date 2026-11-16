import { RestaurantCardSkeleton } from '../components/RestaurantCard';
import { Skeleton } from '../components/ui';
import p from './pages.module.css';

/** The rough shape of a page while its chunk downloads. */
export function PageFallback() {
  return (
    <div className="container" aria-busy="true" style={{ paddingTop: 20, display: 'grid', gap: 20 }}>
      <Skeleton w={240} h={34} />
      <div className={p.grid}>
        {Array.from({ length: 3 }, (_, i) => (
          <RestaurantCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
