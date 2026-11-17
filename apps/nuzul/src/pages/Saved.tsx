import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { navigate, usePageMeta } from '@pf/core/react/router';
import { api } from '../api/services';
import { Icon } from '../components/Icon';
import { Button, EmptyState, ErrorState } from '../components/ui';
import { UnitCard, UnitCardSkeleton } from '../components/UnitCard';
import p from './pages.module.css';
import { useRequireUser } from './Trips';

export default function Saved() {
  const { t } = useI18n();
  usePageMeta(t('saved.title'), t('app.name'));
  const user = useRequireUser('/saved');
  const q = useQuery(user ? 'favorites' : null, api.me.favorites);
  if (!user) return null;
  return (
    <div className={`container ${p.page}`}>
      <h1 className={p.pageTitle}>{t('saved.title')}</h1>
      {q.status === 'error' ? (
        <ErrorState error={q.error} onRetry={q.refetch} />
      ) : q.data && !q.data.length ? (
        <EmptyState art={<Icon name="heart" size={44} />} title={t('saved.empty')} body={t('saved.emptyBody')} action={<Button onClick={() => navigate('/search')}>{t('error.404.cta')}</Button>} />
      ) : (
        <div className={p.grid}>{q.data ? q.data.map((u, i) => <UnitCard key={u.id} u={u} index={i} />) : Array.from({ length: 3 }, (_, i) => <UnitCardSkeleton key={i} />)}</div>
      )}
    </div>
  );
}
