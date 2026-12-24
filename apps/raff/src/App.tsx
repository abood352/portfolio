import { I18nProvider, useI18n } from '@pf/core/react/i18n';
import { matchPath, useLocation } from '@pf/core/react/router';
import { lazyPage } from '@pf/core/react/lazyPage';
import { Component, Suspense, useEffect, type ComponentType, type ReactNode } from 'react';
import { BottomNav } from './components/BottomNav';
import { CartDrawer } from './components/CartDrawer';
import { DevPanel } from './components/DevPanel';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { ErrorState, Toaster } from './components/ui';
import { ar } from './i18n/ar';
import { en } from './i18n/en';
import { PageFallback } from './pages/PageFallback';
import { cart } from './state/cart';
import { session } from './state/session';
import { wishlist } from './state/wishlist';

const dicts = { ar, en };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each page declares the params it reads
type Page = ReturnType<typeof lazyPage<ComponentType<{ params: any }>>>;

/** Every page is its own chunk, so the first visit downloads only what it shows. */
const pages = {
  home: lazyPage(() => import('./pages/Home')),
  shop: lazyPage(() => import('./pages/Shop')),
  product: lazyPage(() => import('./pages/Product')),
  checkout: lazyPage(() => import('./pages/Checkout')),
  order: lazyPage(() => import('./pages/Order')),
  track: lazyPage(() => import('./pages/Track')),
  auth: lazyPage(() => import('./pages/Auth')),
  account: lazyPage(() => import('./pages/Account')),
  admin: lazyPage(() => import('./pages/admin/Admin')),
  notFound: lazyPage(() => import('./pages/NotFound')),
} satisfies Record<string, Page>;

const routes: [string, Page][] = [
  ['/', pages.home],
  ['/shop', pages.shop],
  ['/p/:slug', pages.product],
  ['/checkout', pages.checkout],
  ['/order/:number', pages.order],
  ['/track', pages.track],
  ['/login', pages.auth],
  ['/register', pages.auth],
  ['/account', pages.account],
  ['/account/:tab', pages.account],
  ['/admin', pages.admin],
  ['/admin/:section', pages.admin],
];

export function resolve(path: string) {
  for (const [pattern, page] of routes) {
    const params = matchPath(pattern, path);
    if (params) return { page, params: { ...params, path } };
  }
  return { page: pages.notFound, params: { path } };
}

/** A page chunk that fails to load (offline, blocked) shows a retry instead of a blank screen. */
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
  const isAdmin = path.startsWith('/admin');

  useEffect(() => {
    session.refresh().then(() => wishlist.load());
  }, []);
  // any navigation (links, back button, typed URL) closes the cart drawer
  useEffect(() => cart.close(), [path]);

  return (
    <>
      <a href="#main" className="sr-only" onClick={(e) => (e.preventDefault(), document.getElementById('main')?.focus())}>
        {t('skip')}
      </a>
      {!isAdmin && <Header />}
      <main id="main" tabIndex={-1} style={{ outline: 'none' }}>
        <PageBoundary path={path}>
        <Suspense fallback={<PageFallback admin={isAdmin} />}>
          <Page key={isAdmin || path.startsWith("/account") ? undefined : path} params={params} />
        </Suspense>
        </PageBoundary>
      </main>
      {!isAdmin && <Footer />}
      {!isAdmin && path !== '/checkout' && !path.startsWith('/p/') && <BottomNav />}
      <CartDrawer />
      <Toaster />
      <DevPanel />
    </>
  );
}

export function App() {
  return (
    <I18nProvider dicts={dicts} storageKey="raff-lang">
      <Shell />
    </I18nProvider>
  );
}
