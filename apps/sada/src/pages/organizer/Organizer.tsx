import { useI18n } from '@pf/core/react/i18n';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { useEffect } from 'react';
import { Icon } from '../../components/Icon';
import { Button, EmptyState } from '../../components/ui';
import { session, useUser } from '../../state/session';
import p from '../pages.module.css';
import o from './org.module.css';
import { lazy, Suspense } from 'react';
import { Skeleton } from '../../components/ui';

const OrgEvents = lazy(() => import('./OrgEvents'));
const OrgEvent = lazy(() => import('./OrgEvent'));
const Scanner = lazy(() => import('./Scanner'));
const Guests = lazy(() => import('./Guests'));

/** The organizer dashboard shell: sections `events`, `event/:id` (stats + occupancy heat-map) and `scanner`. */
export default function Organizer({ params }: { params: { section?: string; id?: string; path: string } }) {
  const { t } = useI18n();
  const user = useUser();
  usePageMeta(t('nav.organizer'), t('app.name'));
  useEffect(() => {
    if (!user) navigate(`/login?as=organizer&next=${encodeURIComponent(params.path)}`, { replace: true });
  }, [user, params.path]);
  if (!user) return null;
  if (user.role !== 'organizer')
    return (
      <div className={`container ${p.page}`}>
        <EmptyState
          art={<Icon name="chart" size={64} />}
          title={t('org.fanOnly.title')}
          body={t('org.fanOnly.body')}
          action={
            <Button
              onClick={async () => {
                await session.logout();
                navigate('/login?as=organizer');
              }}
            >
              {t('org.fanOnly.cta')}
            </Button>
          }
        />
      </div>
    );

  const view = params.id ? 'event' : params.section === 'scanner' ? 'scanner' : params.section === 'guests' ? 'guests' : 'events';
  return (
    <div className={`container ${o.page}`}>
      <nav className={o.nav} aria-label={t('nav.organizer')}>
        <Link to="/organizer" aria-current={view === 'events' || view === 'event' ? 'page' : undefined}>
          <Icon name="board" size={18} /> {t('org.nav.events')}
        </Link>
        <Link to="/organizer/scanner" aria-current={view === 'scanner' ? 'page' : undefined}>
          <Icon name="qr" size={18} /> {t('nav.scanner')}
        </Link>
        <Link to="/organizer/guests" aria-current={view === 'guests' ? 'page' : undefined}>
          <Icon name="users" size={18} /> {t('guests.nav')}
        </Link>
      </nav>
      <div className={o.body}>
        <Suspense fallback={<Skeleton h={300} r={20} />}>
          {view === 'events' && <OrgEvents />}
          {view === 'event' && <OrgEvent id={params.id!} />}
          {view === 'scanner' && <Scanner />}
          {view === 'guests' && <Guests />}
        </Suspense>
      </div>
    </div>
  );
}
