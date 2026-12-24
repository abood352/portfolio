import { relative } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, setCached, useQuery } from '@pf/core/react/query';
import { Link, navigate, setQuery, usePageMeta, useLocation } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect } from 'react';
import { api } from '../api/services';
import type { SavedSearch } from '../api/types';
import { Icon } from '../components/Icon';
import { ListingCard, ListingCardSkeleton } from '../components/ListingCard';
import { Button, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { toSearch } from '../state/query';
import { useUser } from '../state/session';
import p from './pages.module.css';

export function useRequireUser(next: string) {
  const user = useUser();
  useEffect(() => {
    // session.ts restores the user synchronously, so a missing user here means signed out
    if (!user) navigate(`/login?next=${encodeURIComponent(next)}`, { replace: true });
  }, [user, next]);
  return user;
}

export default function Saved() {
  const { t } = useI18n();
  usePageMeta(t('saved.title'), t('app.name'));
  const user = useRequireUser('/saved');
  const { query } = useLocation();
  const tab = query.get('tab') === 'searches' ? 'searches' : 'listings';
  const favs = useQuery(user ? 'favorites' : null, api.me.favorites);
  const searches = useQuery(user ? 'searches' : null, api.me.searches);
  if (!user) return null;

  return (
    <div className={`container ${p.page}`}>
      <div className={p.pageHead}>
        <h1>{t('saved.title')}</h1>
      </div>
      <div className={p.tabs} role="tablist">
        {(['listings', 'searches'] as const).map((x) => (
          <button key={x} role="tab" aria-selected={tab === x} onClick={() => setQuery({ tab: x === 'listings' ? null : x })}>
            {t(`saved.${x}`)}
            {x === 'listings' && favs.data && <span className="num">{favs.data.length}</span>}
            {x === 'searches' && searches.data && <span className="num">{searches.data.length}</span>}
          </button>
        ))}
      </div>

      {tab === 'listings' ? (
        favs.status === 'error' ? (
          <ErrorState error={favs.error} onRetry={favs.refetch} />
        ) : favs.data && !favs.data.length ? (
          <EmptyState art={<Icon name="heart" size={44} />} title={t('saved.listings')} body={t('saved.noListings')} action={<Button onClick={() => navigate('/search?purpose=sale')}>{t('error.404.cta')}</Button>} />
        ) : (
          <div className={p.grid}>{favs.data ? favs.data.map((x) => <ListingCard key={x.id} l={x} />) : Array.from({ length: 3 }, (_, i) => <ListingCardSkeleton key={i} />)}</div>
        )
      ) : searches.status === 'error' ? (
        <ErrorState error={searches.error} onRetry={searches.refetch} />
      ) : searches.data && !searches.data.length ? (
        <EmptyState art={<Icon name="bell" size={44} />} title={t('saved.searches')} body={t('saved.noSearches')} action={<Button onClick={() => navigate('/search?purpose=sale')}>{t('error.404.cta')}</Button>} />
      ) : (
        <ul className={p.searchList}>{searches.data ? searches.data.map((s) => <SearchRow key={s.id} s={s} />) : Array.from({ length: 2 }, (_, i) => <Skeleton key={i} h={76} r={4} />)}</ul>
      )}
    </div>
  );
}

function SearchRow({ s }: { s: SavedSearch }) {
  const { t, lang } = useI18n();
  const q = s.query;
  const bits = [q.purpose && t(`purpose.${q.purpose}`), q.city && t(`city.${q.city}`), ...(q.type ?? []).map((x) => t(`type.${x}`)), q.beds && t('search.plus', { n: q.beds }) + ' ' + t('search.beds')].filter(Boolean);
  return (
    <li className={p.searchRow}>
      <span className={p.searchIcon}>
        <Icon name="bell" size={18} />
      </span>
      <div>
        <Link to={`/search?${toSearch(q)}`} onClick={() => void api.me.seenSearch(s.id).then(() => invalidate('searches'))}>
          <b>{s.name}</b>
        </Link>
        <small>
          {bits.join(' · ')} · {relative(s.createdAt, lang)}
        </small>
      </div>
      {s.newCount > 0 && <span className={p.newCount}>{t('saved.new', { n: s.newCount })}</span>}
      {s.alerts && (
        <span className={p.alertsOn} title={t('saved.alertsOn')}>
          <Icon name="bell" size={14} />
          <span className="sr-only">{t('saved.alertsOn')}</span>
        </span>
      )}
      <button
        className={p.rowDelete}
        aria-label={`${t('common.delete')}: ${s.name}`}
        onClick={async () => {
          setCached<SavedSearch[]>('searches', (old) => (old ?? []).filter((x) => x.id !== s.id));
          try {
            await api.me.deleteSearch(s.id);
            toast(t('saved.deleted'), { tone: 'info', action: { label: t('common.undo'), run: () => void api.me.restoreSearch(s).then(() => invalidate('searches')) } });
          } catch {
            toast(t('error.generic'), { tone: 'err' });
          }
          invalidate('searches');
        }}
      >
        <Icon name="trash" size={16} />
      </button>
    </li>
  );
}
