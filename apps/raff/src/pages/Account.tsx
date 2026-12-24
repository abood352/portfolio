import { date } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { invalidate, useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import { useEffect, useState } from 'react';
import { api } from '../api/services';
import { Icon } from '../components/Icon';
import { ProductArt } from '../components/ProductArt';
import { ProductCard, ProductCardSkeleton } from '../components/ProductCard';
import { Badge, Button, Dialog, EmptyState, ErrorState, Field, Money, Pagination, SelectField, Skeleton } from '../components/ui';
import cities from '../mock/data/cities.json';
import { session, useUser } from '../state/session';
import { useWishlist } from '../state/wishlist';
import { statusTone } from './Order';
import p from './pages.module.css';

const TABS = ['orders', 'wishlist', 'addresses'] as const;

function Orders() {
  const { t, lang } = useI18n();
  const [page, setPage] = useState(1);
  const res = useQuery(`orders:${page}`, () => api.orders.mine(page));
  if (res.status === 'error') return <ErrorState error={res.error} onRetry={res.refetch} />;
  if (!res.data) return <div style={{ display: 'grid', gap: 12 }}>{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} h={92} r={16} />)}</div>;
  if (!res.data.items.length)
    return <EmptyState art={<ProductArt kind="bowl" color="#efe6d4" />} title={t('account.orders.empty')} action={<Button onClick={() => navigate('/shop')}>{t('cart.empty.cta')}</Button>} />;
  return (
    <>
      <ul className={p.orderList}>
        {res.data.items.map((o) => (
          <li key={o.id}>
            <Link to={`/order/${o.number}`}>
              <span className={p.orderArts}>
                {o.lines.slice(0, 3).map((l) => (
                  <span key={l.variantId}>
                    <ProductArt kind={l.art} color={l.hex} />
                  </span>
                ))}
              </span>
              <span className={p.orderInfo}>
                <b className="ltr num">{o.number}</b>
                <small>{date(o.createdAt, lang)}</small>
              </span>
              <Badge tone={statusTone(o.status)}>{t(`order.status.${o.status}`)}</Badge>
              <Money value={o.totals.total} size="sm" />
              <Icon name="chevron-end" size={18} />
            </Link>
          </li>
        ))}
      </ul>
      <Pagination page={res.data.page} pages={res.data.pages} onPage={setPage} />
    </>
  );
}

function Wishlist() {
  const { t } = useI18n();
  const user = useUser();
  const ids = useWishlist();
  // guests: resolve local ids through the catalog; members: the API returns full products
  const res = useQuery(user ? `wishlist:${[...ids].join(',')}` : `wishlist-guest:${[...ids].join(',')}`, async () => {
    if (user) return api.me.wishlist();
    const all = await api.catalog.products({ limit: 100 });
    return all.items.filter((x) => ids.has(x.id));
  });
  if (res.status === 'error') return <ErrorState error={res.error} onRetry={res.refetch} />;
  if (!res.data)
    return (
      <div className={p.productGrid}>
        {Array.from({ length: 3 }, (_, i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </div>
    );
  const list = res.data.filter((x) => ids.has(x.id));
  if (!list.length) return <EmptyState art={<ProductArt kind="vase" color="#c4857a" />} title={t('account.wishlist')} body={t('account.wishlist.empty')} action={<Button onClick={() => navigate('/shop')}>{t('cart.empty.cta')}</Button>} />;
  return (
    <div className={p.productGrid}>
      {list.map((prod) => (
        <ProductCard key={prod.id} product={prod} />
      ))}
    </div>
  );
}

const emptyAddress = { label: '', name: '', phone: '', city: cities[0], district: '', street: '', building: '', postal: '' };

function AddressForm({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const [f, setF] = useState(emptyAddress);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const field = (key: keyof typeof emptyAddress, label: string, placeholder?: string) => (
    <Field label={label} value={f[key]} placeholder={placeholder} error={errors[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
  );
  return (
    <form
      className="address-form"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        const bad: Record<string, string> = {};
        for (const key of ['name', 'phone', 'district', 'street', 'building'] as const) if (!f[key].trim()) bad[key] = t('v.REQUIRED');
        if (f.phone.trim() && !/^(05|\+9665)\d{8}$/.test(f.phone.replace(/\s/g, ''))) bad.phone = t('v.phone');
        setErrors(bad);
        if (Object.keys(bad).length) return;
        setBusy(true);
        try {
          await api.me.addAddress({ ...f, label: f.label.trim() || t('account.addresses.label.ph') });
          invalidate('addresses');
          toast(t('account.addresses.added'));
          onDone();
        } catch {
          toast(t('error.generic'), { tone: 'err' });
        } finally {
          setBusy(false);
        }
      }}
    >
      {field('label', t('account.addresses.label'), t('account.addresses.label.ph'))}
      {field('name', t('checkout.name'))}
      {field('phone', t('checkout.phone'), '05XXXXXXXX')}
      <SelectField label={t('checkout.city')} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })}>
        {cities.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </SelectField>
      {field('district', t('checkout.district'))}
      {field('street', t('checkout.street'))}
      {field('building', t('checkout.building'))}
      {field('postal', `${t('checkout.postal')} (${t('common.optional')})`)}
      <Button type="submit" loading={busy}>
        {t('common.save')}
      </Button>
    </form>
  );
}

function Addresses() {
  const { t } = useI18n();
  const res = useQuery('addresses', api.me.addresses);
  const [adding, setAdding] = useState(false);
  if (res.status === 'error') return <ErrorState error={res.error} onRetry={res.refetch} />;
  if (!res.data) return <Skeleton h={120} r={16} />;
  const add = <Button onClick={() => setAdding(true)}>{t('account.addresses.add')}</Button>;
  return (
    <>
      {res.data.length ? add : <EmptyState title={t('account.addresses.empty')} body={t('account.addresses.empty.body')} action={add} />}
      <Dialog open={adding} onClose={() => setAdding(false)} title={t('account.addresses.add')}>
        <AddressForm onDone={() => setAdding(false)} />
      </Dialog>
    <ul className={p.addressList}>
      {res.data.map((a) => (
        <li key={a.id} className={p.card}>
          <b>
            <Icon name="pin" size={16} /> {a.label}
          </b>
          <p>
            {a.name} · <span dir="ltr">{a.phone}</span>
            <br />
            {a.street} {a.building}، {a.district}، {a.city}
            {a.shortCode && (
              <>
                <br />
                <span className="ltr">{a.shortCode}</span>
              </>
            )}
          </p>
          <Button
            variant="quiet"
            size="sm"
            onClick={async () => {
              const { id, ...rest } = a;
              try {
                await api.me.removeAddress(id);
              } catch {
                toast(t('error.generic'), { tone: 'err' });
                return;
              }
              invalidate('addresses');
              toast(t('account.addresses.removed'), {
                tone: 'info',
                action: {
                  label: t('common.undo'),
                  run: async () => {
                    await api.me.addAddress(rest).catch(() => toast(t('error.generic'), { tone: 'err' }));
                    invalidate('addresses');
                  },
                },
              });
            }}
          >
            <Icon name="trash" size={16} /> {t('common.delete')}
          </Button>
        </li>
      ))}
    </ul>
    </>
  );
}

export default function Account({ params }: { params: { tab?: string } }) {
  const { t } = useI18n();
  const user = useUser();
  const tab = (TABS as readonly string[]).includes(params.tab ?? '') ? (params.tab as (typeof TABS)[number]) : 'orders';
  usePageMeta(t(`account.${tab}`), t('app.name'));

  useEffect(() => {
    // the wishlist works for guests; orders and addresses need an account
    if (!user && tab !== 'wishlist') navigate(`/login?next=${encodeURIComponent('/account/' + tab)}`, { replace: true });
  }, [user, tab]);
  if (!user && tab !== 'wishlist') return null;

  return (
    <div className={`container ${p.account}`}>
      <header className={p.accountHead}>
        <div>
          <h1>{user ? t('auth.welcome', { name: user.name.split(' ')[0] }) : t('account.wishlist')}</h1>
          {user && <p className={p.muted}>{user.email}</p>}
        </div>
        {user && (
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              await session.logout();
              toast(t('auth.loggedOut'), { tone: 'info' });
              navigate('/');
            }}
          >
            <Icon name="logout" size={16} /> {t('auth.logout')}
          </Button>
        )}
      </header>
      {user && (
        <nav className={p.tabs} aria-label={t('account.title')}>
          {TABS.map((x) => (
            <Link key={x} to={`/account/${x}`} aria-current={x === tab ? 'page' : undefined}>
              {t(`account.${x}`)}
            </Link>
          ))}
          {user.role === 'admin' && (
            <Link to="/admin">
              <Icon name="chart" size={16} /> {t('nav.admin')}
            </Link>
          )}
        </nav>
      )}
      <div className={p.tabPanel} key={tab}>
        {tab === 'orders' && <Orders />}
        {tab === 'wishlist' && <Wishlist />}
        {tab === 'addresses' && <Addresses />}
      </div>
    </div>
  );
}
