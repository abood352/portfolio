import { I18nProvider, useI18n } from '@pf/core/react/i18n';
import { lazyPage } from '@pf/core/react/lazyPage';
import { matchPath, useLocation } from '@pf/core/react/router';
import { Component, Suspense, useEffect, type ComponentType, type ReactNode } from 'react';
import { DevPanel } from './components/DevPanel';
import { Footer, Header, TabBar } from './components/Shell';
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
  search: lazyPage(() => import('./pages/Search')),
  unit: lazyPage(() => import('./pages/Unit')),
  book: lazyPage(() => import('./pages/Checkout')),
  trips: lazyPage(() => import('./pages/Trips')),
  trip: lazyPage(() => import('./pages/Trip')),
  saved: lazyPage(() => import('./pages/Saved')),
  auth: lazyPage(() => import('./pages/Auth')),
  account: lazyPage(() => import('./pages/Account')),
  host: lazyPage(() => import('./pages/host/Host')),
  notFound: lazyPage(() => import('./pages/NotFound')),
} satisfies Record<string, Page>;

const routes: [string, Page][] = [
  ['/', pages.home],
  ['/search', pages.search],
  ['/stay/:slug', pages.unit],
  ['/book/:slug', pages.book],
  ['/trips', pages.trips],
  ['/trips/:id', pages.trip],
  ['/saved', pages.saved],
  ['/login', pages.auth],
  ['/account', pages.account],
  ['/host', pages.host],
  ['/host/:section', pages.host],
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
  const isHost = path.startsWith('/host');
  // search and the host dashboard keep their state while only the query / section changes
  const key = path === '/search' || isHost ? undefined : path;

  useEffect(() => {
    session.refresh();
  }, []);

  return (
    <>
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
      {!isHost && !path.startsWith('/book/') && <Footer />}
      <TabBar />
      <Toaster />
      <DevPanel />
    </>
  );
}

export function App() {
  return (
    <I18nProvider dicts={dicts} storageKey="nuzul-lang">
      <Shell />
    </I18nProvider>
  );
}
