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
  doctors: lazyPage(() => import('./pages/Doctors')),
  doctor: lazyPage(() => import('./pages/Doctor')),
  book: lazyPage(() => import('./pages/Book')),
  appointments: lazyPage(() => import('./pages/Appointments')),
  appointment: lazyPage(() => import('./pages/Appointment')),
  family: lazyPage(() => import('./pages/Family')),
  auth: lazyPage(() => import('./pages/Auth')),
  account: lazyPage(() => import('./pages/Account')),
  clinic: lazyPage(() => import('./pages/clinic/Clinic')),
  notFound: lazyPage(() => import('./pages/NotFound')),
} satisfies Record<string, Page>;

const routes: [string, Page][] = [
  ['/', pages.home],
  ['/doctors', pages.doctors],
  ['/doctor/:slug', pages.doctor],
  ['/book', pages.book],
  ['/appointments', pages.appointments],
  ['/appointments/:id', pages.appointment],
  ['/family', pages.family],
  ['/login', pages.auth],
  ['/account', pages.account],
  ['/clinic', pages.clinic],
  ['/clinic/:section', pages.clinic],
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
  const isClinic = path.startsWith('/clinic');
  // the doctor list and the reception dashboard keep their state while only the query / section changes
  const key = path === '/doctors' || isClinic ? undefined : path;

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
      {!isClinic && path !== '/book' && <Footer />}
      <TabBar />
      <Toaster />
      <DevPanel />
    </>
  );
}

export function App() {
  return (
    <I18nProvider dicts={dicts} storageKey="mawid-lang">
      <Shell />
    </I18nProvider>
  );
}
