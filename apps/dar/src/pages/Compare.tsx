import { amount, sar } from '@pf/core/format';
import { useI18n } from '@pf/core/react/i18n';
import { useQuery } from '@pf/core/react/query';
import { Link, navigate, usePageMeta } from '@pf/core/react/router';
import { toast } from '@pf/core/react/toast';
import type { ReactNode } from 'react';
import { api } from '../api/services';
import type { Listing } from '../api/types';
import { Icon } from '../components/Icon';
import { MarketBadge } from '../components/ListingCard';
import { PropertyArt } from '../components/PropertyArt';
import { Button, EmptyState, ErrorState, Skeleton } from '../components/ui';
import { yearsLabel } from '../components/format';
import { compare, useCompare } from '../state/compare';
import p from './pages.module.css';

interface Row {
  label: string;
  value: (x: Listing) => ReactNode;
  /** higher-is-better score; the best column gets a mark */
  score?: (x: Listing) => number | null;
}

export default function Compare() {
  const { t, l, lang } = useI18n();
  usePageMeta(t('cmp.title'), t('app.name'));
  const { ids } = useCompare();
  const q = useQuery(ids.length ? `compare:${ids.join(',')}` : null, () => Promise.all(ids.map((id) => api.market.listing(id))));

  if (!ids.length) {
    return (
      <div className="container" style={{ paddingBlock: 48 }}>
        <EmptyState art={<Icon name="columns" size={44} />} title={t('cmp.title')} body={t('cmp.empty')} action={<Button onClick={() => navigate('/search?purpose=sale')}>{t('error.404.cta')}</Button>} />
      </div>
    );
  }
  if (q.status === 'error') {
    return (
      <div className="container" style={{ paddingBlock: 48 }}>
        <ErrorState error={q.error} onRetry={q.refetch} />
      </div>
    );
  }

  const items = q.data;
  const rows: Row[] = [
    { label: t('l.price'), value: (x) => <b className="num">{sar(x.price, lang)}</b>, score: (x) => -x.price },
    { label: t('cmp.ppm'), value: (x) => <span className="num">{amount(Math.round(x.price / x.area), lang)}</span>, score: (x) => -x.price / x.area },
    { label: t('l.market'), value: (x) => <MarketBadge delta={x.marketDelta} />, score: (x) => -x.marketDelta },
    { label: t('l.area'), value: (x) => <span className="num">{amount(x.area, lang)} {t('common.m2')}</span>, score: (x) => x.area },
    { label: t('l.bedrooms'), value: (x) => <span className="num">{x.type === 'land' ? '-' : x.bedrooms}</span>, score: (x) => (x.type === 'land' ? null : x.bedrooms) },
    { label: t('l.bathrooms'), value: (x) => <span className="num">{x.type === 'land' ? '-' : x.bathrooms}</span>, score: (x) => (x.type === 'land' ? null : x.bathrooms) },
    { label: t('l.age'), value: (x) => (x.age === 0 ? t('l.ageNew') : yearsLabel(x.age, lang)), score: (x) => -x.age },
    { label: t('l.facing'), value: (x) => t(`facing.${x.facing}`) },
    { label: t('l.street'), value: (x) => <span className="num">{t('l.streetM', { n: x.streetWidth })}</span>, score: (x) => x.streetWidth },
    { label: t('search.district'), value: (x) => l(x.districtName) },
    { label: t('l.features'), value: (x) => (x.features.length ? x.features.map((f) => t(`feature.${f}`)).join('، ') : '-'), score: (x) => x.features.length },
  ];

  const best = (r: Row) => {
    if (!items || !r.score || items.length < 2) return null;
    const scores = items.map((x) => r.score!(x));
    const valid = scores.filter((s): s is number => s !== null);
    if (valid.length < 2) return null;
    const top = Math.max(...valid);
    // no mark when everyone ties
    return valid.every((s) => s === top) ? null : top;
  };

  return (
    <div className={`container ${p.page}`}>
      <div className={p.pageHead}>
        <h1>{t('cmp.title')}</h1>
        <Button variant="quiet" size="sm" onClick={() => {
          const undo = compare.clear();
          toast(t('cmp.cleared'), { tone: 'info', action: { label: t('common.undo'), run: undo } });
        }}>
          <Icon name="trash" size={16} /> {t('cmp.clear')}
        </Button>
      </div>
      <div className={p.cmpScroll}>
        <table className={p.cmp} style={{ ['--cols' as string]: ids.length }}>
          <thead>
            <tr>
              <td />
              {(items ?? ids.map(() => null)).map((x, i) => (
                <th key={x?.id ?? i} scope="col">
                  {x ? (
                    <div className={p.cmpHead}>
                      <PropertyArt type={x.type} palette={x.palette} seed={x.id} className={p.cmpArt} />
                      <Link to={`/l/${x.id}`}>{l(x.title)}</Link>
                      <button onClick={() => compare.toggle(x.id)} aria-label={`${t('common.delete')}: ${l(x.title)}`}>
                        <Icon name="x" size={16} />
                      </button>
                    </div>
                  ) : (
                    <Skeleton h={140} r={4} />
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const top = best(r);
              return (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th>
                  {(items ?? ids.map(() => null)).map((x, i) => {
                    const isBest = x && top !== null && r.score!(x) === top;
                    return (
                      <td key={x?.id ?? i} data-best={isBest || undefined}>
                        {x ? r.value(x) : <Skeleton w="60%" h={14} />}
                        {isBest && <span className={p.bestMark}>{t('cmp.best')}</span>}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {ids.length < 3 && (
        <p className={p.cmpMore}>
          <Link to="/search?purpose=sale">
            <Icon name="plus" size={16} /> {t('cmp.add')}
          </Link>
        </p>
      )}
    </div>
  );
}
