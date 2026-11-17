import { ListingCardSkeleton } from '../components/ListingCard';
import { Skeleton } from '../components/ui';
import p from './pages.module.css';

/** The rough shape of a page while its chunk downloads. */
export function PageFallback() {
  return (
    <div className="container" aria-busy="true" style={{ paddingTop: 24, display: 'grid', gap: 20 }}>
      <Skeleton w={260} h={34} />
      <div className={p.grid}>
        {Array.from({ length: 3 }, (_, i) => (
          <ListingCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}
