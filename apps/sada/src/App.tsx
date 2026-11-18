import { I18nProvider, useI18n } from '@pf/core/react/i18n';
import { lazyPage } from '@pf/core/react/lazyPage';
import { matchPath, useLocation } from '@pf/core/react/router';
import { Component, Suspense, useEffect, type ComponentType, type ReactNode } from 'react';
import { DevPanel } from './components/DevPanel';
import { Footer, Header, hidesFooter, hidesTabBar, TabBar } from './components/Shell';
import { ErrorState, Toaster } from './components/ui';
import { ar } from './i18n/ar';
import { en } from './i18n/en';
import { PageFallback } from './pages/PageFallback';
import { session } from './state/session';

const dicts = { ar, en };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each page declares the params it reads
type Page = ReturnType<typeof lazyPage<ComponentType<{ params: any }>>>;

/** Every page is its own chunk; the first screen's chunk is preloaded before render (main.tsx). */
const pages = {
  home: lazyPage(() => import('./pages/Home')),
  events: lazyPage(() => import('./pages/Events')),
  event: lazyPage(() => import('./pages/Event')),
  queue: lazyPage(() => import('./pages/Queue')),
  seats: lazyPage(() => import('./pages/Seats')),
  checkout: lazyPage(() => import('./pages/Checkout')),
  tickets: lazyPage(() => import('./pages/Tickets')),
  ticket: lazyPage(() => import('./pages/Ticket')),
  order: lazyPage(() => import('./pages/Order')),
  auth: lazyPage(() => import('./pages/Auth')),
  account: lazyPage(() => import('./pages/Account')),
  organizer: lazyPage(() => import('./pages/organizer/Organizer')),
  notFound: lazyPage(() => import('./pages/NotFound')),
} satisfies Record<string, Page>;

const routes: [string, Page][] = [
  ['/', pages.home],
  ['/events', pages.events],
  ['/events/:slug', pages.event],
  ['/events/:slug/queue', pages.queue],
  ['/events/:slug/seats', pages.seats],
  ['/checkout/:holdId', pages.checkout],
  ['/tickets', pages.tickets],
  ['/tickets/:id', pages.ticket],
  ['/orders/:id', pages.order],
  ['/login', pages.auth],
  ['/account', pages.account],
  ['/organizer', pages.organizer],
  ['/organizer/event/:id', pages.organizer],
  ['/organizer/:section', pages.organizer],
];

export function resolve(path: string) {
  for (const [pattern, page] of routes) {
    const params = matchPath(pattern, path);
    if (params) return { page, params: { ...params, path } };
  }
  return { page: pages.notFound, params: { path } };
}

/** A page chunk that fails to load (offline) shows a retry instead of a blank screen. */
class PageBoundary extends Component<{ children: ReactNode; path: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidUpdate(prev: { path: string }) {
    if (prev.path !== this.props.path && this.state.failed) this.setState({ failed: false });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="container" style={{ paddingBlock: 48 }}>
        <ErrorState onRetry={() => location.reload()} />
      </div>
    );
  }
}

function Shell() {
  const { path } = useLocation();
  const { t } = useI18n();
  const { page: Page, params } = resolve(path);
  // the events list and the organizer dashboard keep their state while only the query / section changes
  const key = path === '/events' || path.startsWith('/organizer') ? undefined : path;
  // pages with their own bottom bar (event, seat map, checkout) hide the tab bar, so toasts sit lower
  const noTabs = hidesTabBar(path);

  useEffect(() => {
    session.refresh();
  }, []);

  return (
    <div style={noTabs ? ({ ['--tabbar-h' as string]: '0px' } as React.CSSProperties) : undefined}>
      <a href="#main" className="sr-only" onClick={(e) => (e.preventDefault(), document.getElementById('main')?.focus())}>
        {t('skip')}
      </a>
      <Header />
      <main id="main" tabIndex={-1} style={{ outline: 'none' }}>
        <PageBoundary path={path}>
          <Suspense fallback={<PageFallback />}>
            <Page key={key} params={params} />
          </Suspense>
        </PageBoundary>
      </main>
      {!hidesFooter(path) && <Footer />}
      <TabBar />
      <Toaster />
      <DevPanel />
    </div>
  );
}

export function App() {
  return (
    <I18nProvider dicts={dicts} storageKey="sada-lang">
      <Shell />
    </I18nProvider>
  );
}
