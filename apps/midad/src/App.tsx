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
  chat: lazyPage(() => import('./pages/Chat')),
  templates: lazyPage(() => import('./pages/Templates')),
  template: lazyPage(() => import('./pages/Template')),
  docs: lazyPage(() => import('./pages/Docs')),
  doc: lazyPage(() => import('./pages/Doc')),
  history: lazyPage(() => import('./pages/History')),
  usage: lazyPage(() => import('./pages/Usage')),
  settings: lazyPage(() => import('./pages/Settings')),
  login: lazyPage(() => import('./pages/Login')),
  notFound: lazyPage(() => import('./pages/NotFound')),
} satisfies Record<string, Page>;

const routes: [string, Page][] = [
  ['/', pages.home],
  ['/chat', pages.chat],
  ['/chat/:id', pages.chat],
  ['/templates', pages.templates],
  ['/templates/:id', pages.template],
  ['/docs', pages.docs],
  ['/docs/:id', pages.doc],
  ['/history', pages.history],
  ['/usage', pages.usage],
  ['/settings', pages.settings],
  ['/login', pages.login],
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
  // switching between /chat and /chat/:id keeps the conversation screen mounted
  const key = path.startsWith('/chat') ? 'chat' : path;
  // pages with their own bottom bar (composer, editor) hide the tab bar, so toasts sit lower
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
    <I18nProvider dicts={dicts} storageKey="midad-lang">
      <Shell />
    </I18nProvider>
  );
}
